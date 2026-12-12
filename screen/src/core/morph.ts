/*
 * Minimal DOM morphing: patch `root` so its children match `html`, reusing
 * existing nodes where the tag is the same. Screens re-render often (the
 * printer model ticks every second), and replacing innerHTML would drop taps
 * that land between pointerdown and pointerup, focus and caret position.
 */
export function morph(root: Element, html: string): void {
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    morphChildren(root, tpl.content);
}

function sameNode(a: Node, b: Node): boolean {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType !== Node.ELEMENT_NODE) return true;
    const ea = a as Element;
    const eb = b as Element;
    return (
        ea.tagName === eb.tagName &&
        ea.id === eb.id &&
        ea.getAttribute("data-key") === eb.getAttribute("data-key")
    );
}

function morphChildren(from: Node, to: Node) {
    const oldNodes = Array.from(from.childNodes);
    const newNodes = Array.from(to.childNodes);
    newNodes.forEach((nb, i) => {
        const na = oldNodes[i];
        if (!na) {
            from.appendChild(nb);
        } else if (!sameNode(na, nb)) {
            from.replaceChild(nb, na);
        } else if (na.nodeType === Node.ELEMENT_NODE) {
            morphAttributes(na as Element, nb as Element);
            morphChildren(na, nb);
        } else if (na.nodeValue !== nb.nodeValue) {
            na.nodeValue = nb.nodeValue;
        }
    });
    for (let i = newNodes.length; i < oldNodes.length; i++) {
        from.removeChild(oldNodes[i]);
    }
}

function morphAttributes(from: Element, to: Element) {
    for (const attr of Array.from(from.attributes)) {
        if (!to.hasAttribute(attr.name)) from.removeAttribute(attr.name);
    }
    for (const attr of Array.from(to.attributes)) {
        const old = from.getAttribute(attr.name);
        if (old === attr.value) continue;
        from.setAttribute(attr.name, attr.value);
        // A changed value attribute also resets what the field shows.
        if (attr.name === "value" && from instanceof HTMLInputElement) {
            from.value = attr.value;
        }
    }
}
