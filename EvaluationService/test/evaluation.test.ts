import { beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "child_process";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import axios from "axios";

// Capture the job processor instead of connecting to Redis; stub Docker + HTTP
const captured: { processor?: (job: any) => Promise<any> } = {};
vi.mock("bullmq", () => ({
    Worker: vi.fn(function (this: any, _q: string, processor: any) {
        captured.processor = processor;
        this.on = vi.fn();
    }),
}));
vi.mock("../src/config/redis.config", () => ({ createNewRedisConnection: vi.fn() }));
vi.mock("../src/utils/containers/codeRunner.util", () => ({ runCode: vi.fn() }));
vi.mock("axios");

import { determineFinalVerdict, mapTestCasesWithResults, startWorkers } from "../src/workers/evaluation.worker";
import { runCode } from "../src/utils/containers/codeRunner.util";
import { commands } from "../src/utils/containers/commands.util";

const tc = (output: string) => ({ input: "in", output });

describe("mapTestCasesWithResults", () => {
    it("maps each result to AC / WA / TLE / Error", () => {
        const out = mapTestCasesWithResults(
            [tc("1"), tc("2"), tc("3"), tc("4")],
            [
                { status: "success", output: "1" },
                { status: "success", output: "nope" },
                { status: "time_limit_exceeded", output: "" },
                { status: "failed", output: "Traceback" },
            ],
        );
        expect(out).toEqual(["AC", "WA", "TLE", "Error"]);
    });
});

describe("determineFinalVerdict", () => {
    it.each([
        [["AC", "AC"], "accepted"],
        [["AC", "WA"], "wrong_answer"],
        [["AC", "Error"], "wrong_answer"],
        [["WA", "TLE"], "time_limit_exceeded"],
        [[], "accepted"],
    ])("%j -> %s", (results, verdict) => {
        expect(determineFinalVerdict(results)).toBe(verdict);
    });
});

describe("worker job", () => {
    const job = {
        id: "1",
        data: {
            submissionId: "s1",
            code: "print(input())",
            language: "python",
            problem: { testcases: [tc("a"), tc("b")] },
        },
    };

    beforeEach(async () => {
        vi.mocked(axios.put).mockReset().mockResolvedValue({});
        await startWorkers();
    });

    it("runs every testcase and reports the verdict back to SubmissionService", async () => {
        vi.mocked(runCode)
            .mockResolvedValueOnce({ status: "success", output: "a" })
            .mockResolvedValueOnce({ status: "success", output: "b" });
        expect(await captured.processor!(job)).toEqual(["AC", "AC"]);
        expect(runCode).toHaveBeenCalledTimes(2);
        expect(axios.put).toHaveBeenCalledWith(expect.stringMatching(/\/submissions\/s1$/), {
            status: "accepted",
            submissionData: { status: "accepted", output: ["AC", "AC"] },
        });
    });

    it("doesn't leave the submission pending when the runner throws", async () => {
        vi.mocked(runCode).mockRejectedValue(new Error("docker down"));
        await captured.processor!(job);
        expect(axios.put).toHaveBeenCalledWith(expect.any(String), {
            status: "wrong_answer",
            submissionData: { status: "wrong_answer", output: [] },
        });
    });
});

describe("commands", () => {
    // Execute the generated bash locally to prove code/input survive shell quoting
    const hasPython = (() => { try { execFileSync("python3", ["-V"]); return true; } catch { return false; } })();

    it.skipIf(!hasPython)("python: code with quotes and $vars runs verbatim", () => {
        const code = `x = input()\nprint('got', "$HOME", x)`;
        const [bin, flag, script] = commands.python(code, "it's 'quoted'");
        const out = execFileSync(bin, [flag, script], { cwd: mkdtempSync(join(tmpdir(), "cmd-")) }).toString();
        expect(out.trim()).toBe(`got $HOME it's 'quoted'`);
    });
});
