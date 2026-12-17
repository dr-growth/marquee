import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// The contract asks for one self-contained index.html: WKWebView refuses
// `type=module crossorigin` scripts over file://, and one file loads the same
// way from a .app, a .saver, GitHub Pages and a TV browser. The bundle is an
// IIFE, so it runs as a classic script placed at the end of <body>.
function singleFile(): Plugin {
  return {
    name: "marquee-single-file",
    enforce: "post",
    generateBundle(_options, bundle) {
      const html = bundle["index.html"];
      if (html?.type !== "asset") throw new Error("single-file: index.html missing from bundle");
      let page = String(html.source);
      for (const [fileName, item] of Object.entries(bundle)) {
        if (fileName === "index.html") continue;
        if (item.type === "chunk") {
          const code = item.code.replace(/<\/(script)/gi, "<\\/$1");
          page = page.replace(new RegExp(`<script[^>]*src="[^"]*${escapeRegExp(fileName)}"[^>]*></script>\\s*`), "");
          page = page.replace("</body>", () => `<script>${code}</script>\n</body>`);
        } else if (fileName.endsWith(".css")) {
          page = page.replace(
            new RegExp(`<link[^>]*href="[^"]*${escapeRegExp(fileName)}"[^>]*>`),
            () => `<style>${String(item.source)}</style>`,
          );
        } else {
          throw new Error(`single-file: unexpected sibling asset ${fileName}`);
        }
        delete bundle[fileName];
      }
      html.source = page;
    },
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default defineConfig({
  plugins: [react(), singleFile()],
  base: "./",
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2019",
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      output: { format: "iife", inlineDynamicImports: true },
    },
  },
});
