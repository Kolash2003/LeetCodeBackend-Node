// mongosh seed for load tests: mongosh --quiet k6/seed.js
// 2k problems (~2KB markdown, 10 testcases each), 200k submissions over those problems
const pdb = db.getSiblingDB(process.env.PROBLEM_DB || "lc_problem_bench");
const sdb = db.getSiblingDB(process.env.SUBMISSION_DB || "lc_submission_bench");
pdb.dropDatabase();
sdb.dropDatabase();

const words = "array graph tree sum string window heap stack queue matrix dp greedy".split(" ");
const para = (i) => Array.from({ length: 40 }, (_, j) => words[(i * 7 + j) % words.length]).join(" ");
const diff = ["easy", "medium", "hard"];
const now = new Date();

const problems = Array.from({ length: 2000 }, (_, i) => ({
    title: `Problem ${i} ${words[i % words.length]}`,
    description: `## Problem ${i}\n\n${para(i)}\n\n${para(i + 1)}\n\n${para(i + 2)}\n\n\`\`\`\ninput: 1 2 3\n\`\`\``,
    difficulty: diff[i % 3],
    editorial: para(i + 3),
    testcases: Array.from({ length: 10 }, (_, t) => ({ _id: new ObjectId(), input: `${t} ${i}`, output: `${t + i}` })),
    createdAt: new Date(now - i * 1000), updatedAt: now, __v: 0,
}));
const ids = pdb.problems.insertMany(problems).insertedIds;
pdb.problems.createIndex({ title: 1 }, { unique: true });
pdb.problems.createIndex({ difficulty: 1 });

const pids = Object.values(ids).map(String);
for (let b = 0; b < 20; b++) {
    sdb.submissions.insertMany(Array.from({ length: 10000 }, (_, k) => ({
        problemId: pids[(b * 10000 + k) % pids.length],
        code: "n = int(input())\nprint(n * 2)\n",
        language: k % 2 ? "python" : "cpp",
        status: "accepted",
        submissionData: { status: "accepted", output: ["AC"] },
        createdAt: now, updatedAt: now, __v: 0,
    })));
}
sdb.submissions.createIndex({ status: 1, createdAt: -1 });
print(`seeded ${pdb.problems.countDocuments()} problems, ${sdb.submissions.countDocuments()} submissions`);
print(`sample problemId: ${pids[0]}`);
