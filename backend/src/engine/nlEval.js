const fs = require('fs');
const path = require('path');
const { compileWorkflowFromDescription } = require('./nlCompiler');
const { validateWorkflowDefinition } = require('./validator');
const { loadNodeCatalog } = require('../loaders/nodeCatalog');

function loadEvalCases() {
  const filePath = path.resolve(__dirname, '../../../data/nl_eval.jsonl');
  const content = fs.readFileSync(filePath, 'utf8');
  return content
    .split(/\n+/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function evaluateCase(testCase) {
  const result = compileWorkflowFromDescription(testCase.description);
  const checks = {};
  const expected = testCase.expect;

  if (expected === 'refusal') {
    const passed = result.ok === false && Boolean(result.explanation);
    return {
      id: testCase.id,
      expected,
      result: passed ? 'pass' : 'fail',
      checks: { refused: passed }
    };
  }

  if (!result.ok) {
    return {
      id: testCase.id,
      expected,
      result: 'fail',
      checks: { publishes: false, required_node_types: false, branching: false }
    };
  }

  const workflow = result.workflow;
  const validationErrors = validateWorkflowDefinition(workflow);
  const nodeTypes = workflow.nodes.map((node) => node.type);
  const requiredNodeTypes = (testCase.assertions.required_node_types || []).every((type) => nodeTypes.includes(type));
  const branching = !testCase.assertions.requires_branching || nodeTypes.includes('condition');
  const publishes = validationErrors.length === 0;

  const pass = publishes && requiredNodeTypes && branching;
  return {
    id: testCase.id,
    expected,
    result: pass ? 'pass' : 'fail',
    checks: { publishes, required_node_types: requiredNodeTypes, branching }
  };
}

function runEval() {
  const cases = loadEvalCases();
  const results = cases.map(evaluateCase);
  const correct = results.filter((entry) => entry.result === 'pass').length;
  const report = {
    total: results.length,
    correct,
    accuracy: Number((correct / results.length).toFixed(2)),
    cases: results
  };

  return report;
}

if (require.main === module) {
  const report = runEval();
  console.log(JSON.stringify(report, null, 2));
}

module.exports = { runEval, evaluateCase, loadEvalCases };
