/**
 * Unicode math the canvas shows (Δ, α, F₁, x², √…) → LaTeX math that compiles
 * under plain pdfLaTeX. Used for point labels and text on lines.
 */
const GREEK: Readonly<Record<string, string>> = {
  α: "alpha", β: "beta", γ: "gamma", δ: "delta", ε: "varepsilon", θ: "theta", λ: "lambda", μ: "mu",
  π: "pi", ρ: "rho", σ: "sigma", τ: "tau", φ: "varphi", ω: "omega",
  Γ: "Gamma", Δ: "Delta", Θ: "Theta", Λ: "Lambda", Π: "Pi", Σ: "Sigma", Φ: "Phi", Ω: "Omega",
};
const SUB = "₀₁₂₃₄₅₆₇₈₉";
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";

export function unicodeMathToTex(text: string): string {
  return text
    .replace(/[₀-₉]+/g, (run) => `_{${[...run].map((c) => SUB.indexOf(c)).join("")}}`)
    .replace(/[⁰¹²³⁴-⁹]+/g, (run) => `^{${[...run].map((c) => SUP.indexOf(c)).join("")}}`)
    .replace(/√\(([^)]*)\)/g, "\\sqrt{$1}")
    .replace(/√(\d+|[A-Za-z])/g, "\\sqrt{$1}")
    .replace(/°/g, "^\\circ")
    .replace(/[α-ωΓ-Ω]/g, (c) => (GREEK[c] ? `\\${GREEK[c]} ` : c))
    .replace(/⊥/g, "\\perp ")
    .replace(/∥/g, "\\parallel ")
    .replace(/→/g, "\\to ")
    .replace(/[ \t]+$/g, "");
}

/** Vietnamese letters (Latin with diacritics) — not Greek or math symbols. */
export const VIETNAMESE_LETTER = /[À-ÃÈ-ÊÌÍÒ-ÕÙÚÝà-ãè-êìíò-õùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]/u;
