import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import request from "supertest";

// External boundaries: ProblemService over HTTP, BullMQ over Redis
vi.mock("../src/api/problem.api", () => ({ getProblemById: vi.fn() }));
vi.mock("../src/producers/submission.producer", () => ({ addSubmissionJob: vi.fn() }));

import app from "../src/app";
import { Submission } from "../src/models/submission.model";
import { getProblemById } from "../src/api/problem.api";
import { addSubmissionJob } from "../src/producers/submission.producer";

const DB = process.env.TEST_DB_URI || "mongodb://127.0.0.1:27017/lc_submission_test";
const problem = { id: "p1", title: "Two Sum", difficulty: "easy", testcases: [{ input: "1 2", output: "3" }] };

beforeAll(() => mongoose.connect(DB));
afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
});
beforeEach(async () => {
    await Submission.deleteMany({});
    vi.mocked(getProblemById).mockReset().mockResolvedValue(problem as any);
    vi.mocked(addSubmissionJob).mockReset().mockResolvedValue("job-1");
});

const submit = (body: object = { problemId: "p1", code: "print(3)", language: "python" }) =>
    request(app).post("/api/v1/submissions").send(body);

describe("POST /submissions", () => {
    it("saves as pending and enqueues a job with the problem attached", async () => {
        const res = await submit();
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({ problemId: "p1", status: "pending", language: "python" });
        expect(addSubmissionJob).toHaveBeenCalledWith({
            submissionId: res.body.data.id,
            problem,
            code: "print(3)",
            language: "python",
        });
    });

    it("404 and nothing saved when the problem does not exist", async () => {
        vi.mocked(getProblemById).mockResolvedValue(null);
        expect((await submit()).status).toBe(404);
        expect(await Submission.countDocuments()).toBe(0);
        expect(addSubmissionJob).not.toHaveBeenCalled();
    });

    it("400 on unsupported language / missing code", async () => {
        expect((await submit({ problemId: "p1", code: "x", language: "java" })).status).toBe(400);
        expect((await submit({ problemId: "p1", language: "cpp" })).status).toBe(400);
    });
});

describe("read / update / delete", () => {
    it("gets by id, 404 unknown, 400 malformed", async () => {
        const { body } = await submit();
        expect((await request(app).get(`/api/v1/submissions/${body.data.id}`)).body.data.code).toBe("print(3)");
        expect((await request(app).get(`/api/v1/submissions/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
        expect((await request(app).get("/api/v1/submissions/nope")).status).toBe(400);
    });

    it("lists by problemId", async () => {
        await submit();
        await submit();
        await submit({ problemId: "p2", code: "x", language: "cpp" });
        const res = await request(app).get("/api/v1/submissions/problem/p1");
        expect(res.body.data).toHaveLength(2);
    });

    it("updates status (the EvaluationService callback)", async () => {
        const { body } = await submit();
        const res = await request(app)
            .put(`/api/v1/submissions/${body.data.id}`)
            .send({ status: "accepted", submissionData: { status: "accepted", output: ["AC"] } });
        expect(res.status).toBe(200);
        expect(res.body.data.status).toBe("accepted");
        expect(res.body.data.submissionData.output).toEqual(["AC"]);
    });

    it("rejects unknown status, 404s missing submission", async () => {
        const { body } = await submit();
        expect((await request(app).put(`/api/v1/submissions/${body.data.id}`).send({ status: "great" })).status).toBe(400);
        const missing = await request(app)
            .put(`/api/v1/submissions/${new mongoose.Types.ObjectId()}`)
            .send({ status: "accepted" });
        expect(missing.status).toBe(404);
    });

    it("deletes, then 404s", async () => {
        const { body } = await submit();
        const url = `/api/v1/submissions/${body.data.id}`;
        expect((await request(app).delete(url)).status).toBe(200);
        expect((await request(app).delete(url)).status).toBe(404);
    });
});
