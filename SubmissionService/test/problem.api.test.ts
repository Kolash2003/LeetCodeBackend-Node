import { describe, expect, it, vi } from "vitest";
import axios from "axios";
import { getProblemById } from "../src/api/problem.api";

vi.mock("axios");

describe("getProblemById", () => {
    it("returns the problem on success", async () => {
        vi.mocked(axios.get).mockResolvedValue({ data: { success: true, data: { id: "p1" } } });
        expect(await getProblemById("p1")).toEqual({ id: "p1" });
        expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/problems\/p1$/));
    });

    it("returns null on 404 / network error / success=false", async () => {
        vi.mocked(axios.get).mockRejectedValueOnce(new Error("404"));
        expect(await getProblemById("x")).toBeNull();
        vi.mocked(axios.get).mockResolvedValueOnce({ data: { success: false } });
        expect(await getProblemById("x")).toBeNull();
    });
});
