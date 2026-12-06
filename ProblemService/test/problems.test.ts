import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app";
import { Problem } from "../src/models/problem.model";

const DB = process.env.TEST_DB_URI || "mongodb://127.0.0.1:27017/lc_problem_test";

beforeAll(async () => {
    await mongoose.connect(DB);
    await Problem.syncIndexes();
});
afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
});
beforeEach(() => Problem.deleteMany({}));

const valid = {
    title: "Two Sum",
    description: "Find **two** numbers",
    difficulty: "easy",
    testcases: [{ input: "1 2", output: "3" }],
};
const create = (body: object = valid) => request(app).post("/api/v1/problems").send(body);

describe("ping", () => {
    it("GET /ping", async () => {
        const res = await request(app).get("/api/v1/ping");
        expect(res.status).toBe(200);
        expect(res.body.message).toBe("Pong!");
    });
    it("GET /ping/health", async () => {
        expect((await request(app).get("/api/v1/ping/health")).text).toBe("OK");
    });
});

describe("POST /problems", () => {
    it("creates a problem and reshapes _id -> id", async () => {
        const res = await create();
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({ title: "Two Sum", difficulty: "easy" });
        expect(res.body.data.id).toBeDefined();
        expect(res.body.data._id).toBeUndefined();
        expect(res.body.data.__v).toBeUndefined();
    });

    it("strips dangerous HTML from markdown", async () => {
        const res = await create({
            ...valid,
            description: "hi <script>alert(1)</script> <img src=x onerror=alert(1)>",
            editorial: "[x](javascript:alert(1))",
        });
        expect(res.status).toBe(201);
        expect(res.body.data.description).not.toMatch(/script|onerror/);
        expect(res.body.data.editorial).not.toMatch(/javascript:/);
    });

    it("400 on invalid body", async () => {
        const res = await create({ title: "", difficulty: "insane" });
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
    });

    it("409 on duplicate title", async () => {
        await create();
        expect((await create()).status).toBe(409);
    });
});

describe("GET /problems", () => {
    it("lists newest first with total", async () => {
        await create({ ...valid, title: "A" });
        await create({ ...valid, title: "B", difficulty: "hard" });
        const res = await request(app).get("/api/v1/problems");
        expect(res.status).toBe(200);
        expect(res.body.total).toBe(2);
        expect(res.body.data.map((p: any) => p.title)).toEqual(["B", "A"]);
    });

    it("gets by id", async () => {
        const { body } = await create();
        const res = await request(app).get(`/api/v1/problems/${body.data.id}`);
        expect(res.status).toBe(200);
        expect(res.body.data.title).toBe("Two Sum");
    });

    it("404 for unknown id, 400 for malformed id", async () => {
        expect((await request(app).get(`/api/v1/problems/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
        expect((await request(app).get("/api/v1/problems/not-an-id")).status).toBe(400);
    });

    it("filters by difficulty and validates the param", async () => {
        await create({ ...valid, title: "A" });
        await create({ ...valid, title: "B", difficulty: "hard" });
        const res = await request(app).get("/api/v1/problems/difficulty/hard");
        expect(res.body.data.map((p: any) => p.title)).toEqual(["B"]);
        expect((await request(app).get("/api/v1/problems/difficulty/insane")).status).toBe(400);
    });
});

describe("GET /problems/search/:query", () => {
    it("matches title or description, case-insensitive", async () => {
        await create({ ...valid, title: "Two Sum" });
        await create({ ...valid, title: "Graph", description: "uses a SUM tree" });
        await create({ ...valid, title: "Other", description: "nothing" });
        const res = await request(app).get("/api/v1/problems/search/sum");
        expect(res.status).toBe(200);
        expect(res.body.data).toHaveLength(2);
    });

    it("treats regex metacharacters literally instead of 500ing", async () => {
        await create({ ...valid, title: "a(b" });
        const res = await request(app).get("/api/v1/problems/search/" + encodeURIComponent("a("));
        expect(res.status).toBe(200);
        expect(res.body.data.map((p: any) => p.title)).toEqual(["a(b"]);
    });

    it("400 on blank query", async () => {
        expect((await request(app).get("/api/v1/problems/search/%20")).status).toBe(400);
    });
});

describe("PUT / DELETE /problems/:id", () => {
    it("updates and re-sanitizes", async () => {
        const { body } = await create();
        const res = await request(app)
            .put(`/api/v1/problems/${body.data.id}`)
            .send({ description: "new <script>x</script>", editorial: "ed" });
        expect(res.status).toBe(200);
        expect(res.body.data.description).not.toMatch(/script/);
        expect(res.body.data.editorial).toBe("ed");
    });

    it("404 updating a missing problem", async () => {
        const res = await request(app).put(`/api/v1/problems/${new mongoose.Types.ObjectId()}`).send({ title: "x" });
        expect(res.status).toBe(404);
    });

    it("deletes, then 404s", async () => {
        const { body } = await create();
        const url = `/api/v1/problems/${body.data.id}`;
        expect((await request(app).delete(url)).status).toBe(200);
        expect((await request(app).delete(url)).status).toBe(404);
    });
});
