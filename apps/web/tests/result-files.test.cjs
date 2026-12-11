const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const clientSource = fs.readFileSync(path.join(__dirname, "../src/lib/api/result-files.ts"), "utf8");
const resultSource = fs.readFileSync(path.join(__dirname, "../src/features/live-commerce/ResultFiles.tsx"), "utf8");
const moduleTest = { exports: {} };
class ApiError extends Error { constructor(status) { super(); this.status = status; } }
new Function("require", "module", "exports", ts.transpileModule(clientSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(
  () => ({ ApiError }), moduleTest, moduleTest.exports,
);
const { resultSelectionProblem, resultDownloadPath } = moduleTest.exports;
const limit = 512 * 1024 ** 2, shape = { max_file_size: limit, max_total_size: 2 * limit, max_files: 20, files: [] };
test("work accepts unknown formats and files without extension up to the API limit", () => {
  assert.equal(resultSelectionProblem([{ size: limit, name: "Course.custom" }, { size: 1, name: "README" }], shape), "");
  assert.match(resultSelectionProblem([{ size: limit + 1 }], shape), /512 МиБ/);
  assert.match(resultSelectionProblem([{ size: 0 }], shape), /Пустые/);
  assert.match(resultSelectionProblem([{ size: limit }], { ...shape, files: [{ size: limit }, { size: 1 }] }), /1 ГиБ/);
});
test("work path stays on the private endpoint and only performers see the picker", () => {
  assert.equal(resultDownloadPath(12, "11111111-2222-4333-8444-555555555555"), "/api/v2/orders/12/result-files/11111111-2222-4333-8444-555555555555/");
  assert.throws(() => resultDownloadPath(12, "https://invalid.test"), error => error.status === 404);
  assert.match(resultSource, /canEdit && !buyer && !published/);
  assert.doesNotMatch(resultSource, /accept=|dangerouslySetInnerHTML/);
});
