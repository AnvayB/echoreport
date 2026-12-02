import { describe, expect, it } from "vitest";
import { collectAllTasks, tasksToCsv, type ExportTask } from "@/lib/taskExport";

const task: ExportTask = {
  id: "task-1", user_id: "owner", task_text: '!! Review SQE, "quotes"\nwith Zoë',
  completed: true, section: "completed", group_title: "SQE",
  analytics_group: "Old classification", task_date: "2026-11-12",
  created_at: "2026-11-08T12:00:00",
};

describe("tasks-only export", () => {
  it("keeps current and historical tasks without filtering or deduplication", () => {
    const csv = tasksToCsv([task, { ...task, id: "old", task_date: "2026-01-01" }, { ...task, id: "pending", completed: false }]);
    expect(csv).toContain('"task-1"');
    expect(csv).toContain('"old"');
    expect(csv).toContain('"pending"');
    expect(csv).toContain('"pending","false"');
    expect(csv).not.toContain("report_draft");
  });
  it("preserves original text, importance, dates and both saved classifications", () => {
    const csv = tasksToCsv([task]);
    expect(csv).toContain('"Review SQE, ""quotes""\nwith Zoë","!! Review SQE, ""quotes""\nwith Zoë","true"');
    expect(csv).toContain('"SQE","SQE","Old classification","2026-11-12","2026-11-08T12:00:00","4"');
  });
  it("resolves historical analytics groups but keeps pending backlog groups and leaves their duration blank", () => {
    const csv = tasksToCsv([{ ...task, task_date: "2026-10-14" }, { ...task, completed: false }]);
    expect(csv).toContain('"Old classification","SQE","Old classification"');
    expect(csv).toContain('"pending","false","completed","SQE","SQE"');
    expect(csv).toContain('"2026-11-08T12:00:00",""');
  });
  it("paginates beyond 1000 records, including an exact full final page", async () => {
    const calls: number[][] = [];
    const result = await collectAllTasks(async (from, to) => {
      calls.push([from, to]);
      return from < 2000 ? Array.from({ length: 1000 }, (_, i) => ({ ...task, id: String(from + i) })) : [];
    });
    expect(result).toHaveLength(2000);
    expect(result[1999].id).toBe("1999");
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });
  it("does not produce a partial export if a historical page fails", async () => {
    await expect(collectAllTasks(async (from) => {
      if (from) throw new Error("Fetch failed");
      return Array.from({ length: 1000 }, () => task);
    })).rejects.toThrow("Fetch failed");
  });
});