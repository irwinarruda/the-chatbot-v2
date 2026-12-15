import type {
  VirtualRootRoute,
  VirtualRouteNode,
} from "@tanstack/virtual-file-routes";

const serverFunctionPrefix = "/_serverFn/";

export function createRouteTemplateMatcher(root: VirtualRootRoute) {
  const templates = collectTemplates(root.children ?? [], "")
    .map((template) => ({ template, segments: toSegments(template) }))
    .sort((a, b) => countParameters(a.segments) - countParameters(b.segments));
  return function matchRouteTemplate(pathname: string): string | undefined {
    if (pathname.startsWith(serverFunctionPrefix)) return "/_serverFn/$id";
    const segments = toSegments(pathname);
    return templates.find(
      (candidate) =>
        candidate.segments.length === segments.length &&
        candidate.segments.every(
          (segment, index) =>
            segment.startsWith("$") || segment === segments[index],
        ),
    )?.template;
  };
}

function collectTemplates(nodes: VirtualRouteNode[], prefix: string): string[] {
  return nodes.flatMap((node) => {
    if (node.type === "index") return [prefix === "" ? "/" : prefix];
    if (node.type === "layout") {
      return collectTemplates(node.children ?? [], prefix);
    }
    if (node.type === "physical") return [];
    const template = `${prefix}${node.path}`;
    return [template, ...collectTemplates(node.children ?? [], template)];
  });
}

function countParameters(segments: string[]): number {
  return segments.filter((segment) => segment.startsWith("$")).length;
}

function toSegments(path: string): string[] {
  return path.split("/").filter(Boolean);
}
