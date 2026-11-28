import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { projectLayers } from "./project-layers.js";

const sourceRoot = fileURLToPath(new URL("../src/", import.meta.url));

function layerOf(path) {
  const [entry] = relative(sourceRoot, path).split(sep);
  return projectLayers.indexOf(entry.replace(/\.[cm]?[jt]sx?$/, ""));
}

function resolveProjectPath(specifier, filename) {
  const path = specifier.split("?")[0];
  const alias = /^#([^/]*)\/(.*)$/.exec(path);

  if (alias != null && (alias[1] === "" || projectLayers.includes(alias[1]))) {
    return resolve(sourceRoot, alias[1], alias[2]);
  }

  if (/^\.{1,2}(\/|$)/.test(path)) {
    return resolve(dirname(filename), path);
  }

  if (path.startsWith("/src/")) {
    return resolve(sourceRoot, path.slice("/src/".length));
  }

  return null;
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      dependency: "{{from}} cannot depend on {{to}} through '{{specifier}}'."
    }
  },

  create(context) {
    const filename = context.physicalFilename;
    const from = layerOf(filename);

    if (from < 0) {
      return {};
    }

    function check(node) {
      const specifier = node?.type === "TemplateLiteral" && node.expressions.length === 0 ?
        node.quasis[0].value.cooked :
        node?.value;

      if (typeof specifier !== "string") {
        return;
      }

      const target = resolveProjectPath(specifier, filename);
      const to = target == null ? -1 : layerOf(target);

      if (to > from) {
        context.report({
          node,
          messageId: "dependency",
          data: { from: projectLayers[from], to: projectLayers[to], specifier }
        });
      }
    }

    return {
      ImportDeclaration: ({ source }) => check(source),
      ImportExpression: ({ source }) => check(source),
      ExportNamedDeclaration: ({ source }) => check(source),
      ExportAllDeclaration: ({ source }) => check(source),
      TSImportType: ({ source }) => check(source),
      TSExternalModuleReference: ({ expression }) => check(expression),
      CallExpression({ callee, arguments: args }) {
        if (callee.type === "Identifier" && callee.name === "require") {
          check(args[0]);
        }
      }
    };
  }
};
