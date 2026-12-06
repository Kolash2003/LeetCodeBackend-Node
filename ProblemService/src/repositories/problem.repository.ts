import { IProblem, Problem } from "../models/problem.model";

// List queries use .lean(): hydrating full Mongoose docs was ~60% of CPU under load (k6/README.md).
// Mirror problemSchema's toJSON so the response shape is unchanged.
const toJSON = ({ _id, __v, ...rest }: any) => ({ ...rest, id: _id }) as IProblem;

export interface IProblemRepository {
    createProblem(problem: Partial<IProblem>): Promise<IProblem>;
    getProblemById(id: string): Promise<IProblem | null>;
    getAllProblems(): Promise<{ problems: IProblem[], total: number }>;
    updateProblem(id: string, updateData: Partial<IProblem>): Promise<IProblem | null>;
    deleteProblem(id: string): Promise<boolean>;
    findByDifficulty(difficulty: "easy" | "medium" | "hard"): Promise<IProblem[]>
    searchProblems(query: string): Promise<IProblem[]>;
}


export class ProblemRepository implements IProblemRepository {
    async createProblem(problem: Partial<IProblem>): Promise<IProblem> {
        const newProblem = new Problem(problem);
        return await newProblem.save();
    }

    async getProblemById(id: string): Promise<IProblem | null> {
        return await Problem.findById(id);
    }

    async getAllProblems(): Promise<{ problems: IProblem[], total: number }> {
        const [problems, total] = await Promise.all([
            Problem.find().sort({ createdAt: -1 }).lean(),
            Problem.countDocuments(),
        ]);
        return { problems: problems.map(toJSON), total }
    }

    async updateProblem(id: string, updateData: Partial<IProblem>): Promise<IProblem | null> {
        return await Problem.findByIdAndUpdate(id, updateData, { new: true });
        // we need to pass new: true to return the updated document
        // generally all findByIdAndUpdate returns the old document
    }

    async deleteProblem(id: string): Promise<boolean> {
        const result = await Problem.findByIdAndDelete(id)
        return result !== null;
    }

    async findByDifficulty(difficulty: "easy" | "medium" | "hard"): Promise<IProblem[]> {
        return (await Problem.find({ difficulty }).sort({ createdAt: -1 }).lean()).map(toJSON);
    }

    async searchProblems(query: string): Promise<IProblem[]> {
        // escape user input: raw regex => 500 on "(" and ReDoS on crafted patterns
        const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        return (await Problem.find({ $or: [{ title: regex }, { description: regex }] }).sort({ createdAt: -1 }).lean()).map(toJSON);
    }
}



