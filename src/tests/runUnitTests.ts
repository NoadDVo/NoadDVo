import { runGeometryTests } from "./geometry/geometry.test";
import { runFillToolTests } from "./interactions/fillTool.test";
import { runImageAndTrimTests } from "./interactions/imageAndTrim.test";
import { runHistoryTests } from "./history/history.test";
import { runSelectionTests } from "./interactions/selection.test";
import { runTextCreationTests } from "./interactions/textCreation.test";
import { runToolbarToolsTests } from "./interactions/toolbarTools.test";
import { runProjectTests } from "./project/project.test";
import { runVectorRendererTests } from "./renderer/vectorRenderer.test";
import { runLiveSyncTests } from "./sync/liveSync.test";
import { runSyncTests } from "./sync/sync.test";
import { runTikzApplyTests } from "./sync/tikzApply.test";
import { runTikzRoundTripTests } from "./tikz/tikzRoundTrip.test";
import { runTikzTests } from "./tikz/tikz.test";
import { runTikzMathTests } from "./tikz/tikzMath.test";
import { runGeometryKitTests } from "./geometry/geometryKit.test";
import { runExactNumberTests } from "./geometry/exactNumber.test";
import { runTeachingToolsTests } from "./geometry/teachingTools.test";
import { runCurvesAndSolidsTests } from "./geometry/curvesAndSolids.test";
import { runLibraryAndExportTests } from "./geometry/libraryAndExport.test";
import { runToolAuditTests } from "./audit/toolAudit.test";
import { runTikzParserTests } from "./tikz/tikzParser.test";
import { runLineStylesTests } from "./tikz/lineStyles.test";
import { runDocumentWrapperTests, runMarkConsistencyTests } from "./tikz/documentWrapper.test";
import { runLatexTypingTests, runQuestionDocxTests, runQuestionTests } from "./questions/questions.test";
import { runSnippetTests } from "./questions/snippets.test";
import { runWorkspaceUxTests } from "./workspace/workspaceUx.test";

const suites = [
  ["geometry", runGeometryTests],
  ["history", runHistoryTests],
  ["selection", runSelectionTests],
  ["fill-tool", runFillToolTests],
  ["image-and-trim", runImageAndTrimTests],
  ["text-creation", runTextCreationTests],
  ["toolbar-tools", runToolbarToolsTests],
  ["renderer", runVectorRendererTests],
  ["sync", runSyncTests],
  ["live-sync", runLiveSyncTests],
  ["tikz-apply", runTikzApplyTests],
  ["tikz", runTikzTests],
  ["tikz-math", runTikzMathTests],
  ["geometry-kit", runGeometryKitTests],
  ["exact-number", runExactNumberTests],
  ["teaching-tools", runTeachingToolsTests],
  ["curves-and-solids", runCurvesAndSolidsTests],
  ["library-and-export", runLibraryAndExportTests],
  ["tool-audit", runToolAuditTests],
  ["tikz-round-trip", runTikzRoundTripTests],
  ["tikz-parser", runTikzParserTests],
  ["project", runProjectTests],
  ["workspace-ux", runWorkspaceUxTests],
  ["line-styles", runLineStylesTests],
  ["document-wrapper", runDocumentWrapperTests],
  ["questions", runQuestionTests],
  ["questions-docx", runQuestionDocxTests],
  ["snippets", runSnippetTests],
  ["latex-typing", runLatexTypingTests],
  ["mark-consistency", runMarkConsistencyTests],
] as const;

// Run every suite and report all failures, instead of stopping at the first one.
const failures: string[] = [];

void (async () => {
  for (const [name, run] of suites) {
    try {
      await run();
      console.log(`ok ${name}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${name}: ${message}`);
      console.log(`FAIL ${name}: ${message}`);
    }
  }

  if (failures.length > 0) {
    console.log(`\n${failures.length} suite(s) failed.`);
    process.exitCode = 1;
  }
})();
