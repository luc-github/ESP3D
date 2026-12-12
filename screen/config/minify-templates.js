/*
 * Webpack loader (prod only): strips the newlines and indentation that the
 * screens' HTML template literals carry, which terser keeps as "\n   " inside
 * strings. Only whitespace next to a tag or a ${...} placeholder is removed,
 * so text such as "24° / 200°" on one line is left alone.
 */
module.exports = function minifyTemplates(source) {
    return source
        .replace(/>\s*\n\s*/g, ">") // ">\n   <tag" / ">\n   text"
        .replace(/\n\s*(?=<)/g, "") // "...}\n   <tag"
        .replace(/\n\s*(?=\$\{)/g, ""); // "...>\n   ${x}"
};
