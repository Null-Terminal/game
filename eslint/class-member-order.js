const visibilityGroups = ["public static", "public", "protected", "private"];
const memberKinds = ["field", "accessor", "constructor", "method"];

function visibility(member) {
  if (member.accessibility === "private" || member.key?.type === "PrivateIdentifier") {
    return 3;
  }

  if (member.accessibility === "protected") {
    return 2;
  }

  return member.static ? 0 : 1;
}

function kind(member) {
  switch (member.type) {
    case "PropertyDefinition":
      if (member.value?.type === "ArrowFunctionExpression" || member.value?.type === "FunctionExpression") {
        return 3;
      }

      return 0;

    case "TSAbstractPropertyDefinition":
      return 0;

    case "AccessorProperty":
    case "TSAbstractAccessorProperty":
      return 1;

    case "MethodDefinition":
    case "TSAbstractMethodDefinition":
      if (member.kind === "get" || member.kind === "set") {
        return 1;
      }

      return member.kind === "constructor" ? 2 : 3;

    default:
      return null;
  }
}

export default {
  meta: {
    type: "layout",
    schema: [],
    messages: {
      order: "Expected {{current}} before {{previous}}."
    }
  },

  create(context) {
    return {
      ClassBody({ body }) {
        let highest = null;

        for (const member of body) {
          const memberKind = kind(member);

          if (memberKind == null) {
            continue;
          }

          const group = visibility(member);
          let memberRank = memberKinds.length + memberKind * visibilityGroups.length + group;

          if (group === 0) {
            memberRank = memberKind;

          } else if (memberKind < 2) {
            memberRank = memberKinds.length + (group - 1) * 2 + memberKind;
          }

          const rank = member.declare ? -1 : memberRank;
          const name = member.declare ? "declare field" : `${visibilityGroups[group]} ${memberKinds[memberKind]}`;

          if (highest != null && rank < highest.rank) {
            context.report({ node: member, messageId: "order", data: { current: name, previous: highest.name } });

          } else {
            highest = { rank, name };
          }
        }
      }
    };
  }
};
