import { projectLayers } from "./project-layers.js";

const projectGroups = projectLayers.map((name) => `#${name}`);
const groups = ["external", ...projectGroups, "other project"];

function importGroup(source) {
  const path = source.startsWith("#/") ? `#${source.slice(2)}` : source;
  const index = projectGroups.findIndex((group) => path === group || path.startsWith(`${group}/`));

  if (index >= 0) {
    return index + 1;
  }

  return /^[#./]/.test(source) ? groups.length - 1 : 0;
}

export default {
  meta: {
    type: "layout",
    schema: [],
    messages: {
      order: "Expected {{current}} imports before {{previous}} imports.",
      spacing: "Separate import groups with a blank line."
    }
  },

  create(context) {
    function groupName(rank) {
      const name = groups[Math.floor(rank / 2)];
      return rank % 2 === 0 ? name : `${name} type`;
    }

    return {
      Program(program) {
        let previous = null;
        let highestRank = -1;

        for (const node of program.body) {
          if (node.type !== "ImportDeclaration" || (node.specifiers.length === 0 && node.importKind !== "type")) {
            previous = null;
            highestRank = -1;
            continue;
          }

          const rank = importGroup(node.source.value) * 2 + Number(node.importKind === "type");

          if (rank < highestRank) {
            context.report({
              node,
              messageId: "order",
              data: { current: groupName(rank), previous: groupName(highestRank) }
            });

          } else if (previous != null && rank > previous.rank) {
            const lines = context.sourceCode.lines.slice(previous.endLine, node.loc.start.line - 1);

            if (!lines.some((line) => line.trim() === "")) {
              context.report({ node, messageId: "spacing" });
            }
          }

          highestRank = Math.max(highestRank, rank);
          previous = { rank, endLine: node.loc.end.line };
        }
      }
    };
  }
};
