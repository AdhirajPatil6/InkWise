import type { AcademicSection } from '../../types';
import type { AcademicEquationExtended, AcademicFormatProfile } from './types';

export interface EquationTemplatePreset {
  id: string;
  label: string;
  symbol: string;
  latex: string;
  category:
    | 'structure'
    | 'calculus'
    | 'linear_algebra'
    | 'greek'
    | 'operators';
}

export const EQUATION_TEMPLATE_PRESETS: EquationTemplatePreset[] = [
  { id: 'frac', label: 'Fraction', symbol: 'a/b', latex: '\\frac{a}{b}', category: 'structure' },
  { id: 'sqrt', label: 'Square Root', symbol: '√x', latex: '\\sqrt{x}', category: 'structure' },
  { id: 'nthroot', label: 'Nth Root', symbol: 'ⁿ√x', latex: '\\sqrt[n]{x}', category: 'structure' },
  { id: 'sub', label: 'Subscript', symbol: 'xᵢ', latex: 'x_{i}', category: 'structure' },
  { id: 'sup', label: 'Superscript', symbol: 'x²', latex: 'x^{2}', category: 'structure' },
  { id: 'integral', label: 'Integral', symbol: '∫', latex: '\\int_{a}^{b} f(x)\\,dx', category: 'calculus' },
  { id: 'sum', label: 'Summation', symbol: '∑', latex: '\\sum_{i=1}^{n} x_{i}', category: 'calculus' },
  { id: 'limit', label: 'Limit', symbol: 'lim', latex: '\\lim_{x \\to \\infty} f(x)', category: 'calculus' },
  { id: 'partial', label: 'Partial Deriv', symbol: '∂', latex: '\\frac{\\partial L}{\\partial \\theta}', category: 'calculus' },
  { id: 'matrix', label: 'Matrix 2×2', symbol: '[M]', latex: '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}', category: 'linear_algebra' },
  { id: 'vector', label: 'Vector', symbol: 'v⃗', latex: '\\vec{x} = [x_1, x_2, \\dots, x_n]^\\top', category: 'linear_algebra' },
  { id: 'aligned', label: 'Aligned Eq', symbol: '≡', latex: '\\begin{aligned} y &= Wx + b \\\\ \\hat{y} &= \\sigma(y) \\end{aligned}', category: 'linear_algebra' },
  { id: 'alpha', label: 'Alpha', symbol: 'α', latex: '\\alpha', category: 'greek' },
  { id: 'beta', label: 'Beta', symbol: 'β', latex: '\\beta', category: 'greek' },
  { id: 'theta', label: 'Theta', symbol: 'θ', latex: '\\theta', category: 'greek' },
  { id: 'lambda', label: 'Lambda', symbol: 'λ', latex: '\\lambda', category: 'greek' },
  { id: 'sigma', label: 'Sigma', symbol: 'Σ', latex: '\\Sigma', category: 'greek' },
  { id: 'approx', label: 'Approx', symbol: '≈', latex: '\\approx', category: 'operators' },
  { id: 'leq', label: 'Less/Eq', symbol: '≤', latex: '\\leq', category: 'operators' },
  { id: 'geq', label: 'Greater/Eq', symbol: '≥', latex: '\\geq', category: 'operators' },
];

export function renumberEquationsAndReferences(
  equations: AcademicEquationExtended[],
  sections: AcademicSection[],
  abstractText = ''
): {
  equations: AcademicEquationExtended[];
  sections: AcademicSection[];
  abstract: string;
} {
  const numMap = new Map<number, number>();
  const nextEqs = equations.map((eq, idx) => {
    const nextNum = idx + 1;
    if (eq.number !== nextNum) numMap.set(eq.number, nextNum);
    return { ...eq, number: nextNum };
  });

  if (numMap.size === 0) {
    return { equations: nextEqs, sections, abstract: abstractText };
  }

  const replaceEqRefs = (text: string): string =>
    text.replace(
      /\b(Equation|Eq\.?)\s*\((\d+)\)/gi,
      (full, prefix: string, numStr: string) => {
        const updated = numMap.get(Number(numStr));
        return updated !== undefined ? `${prefix} (${updated})` : full;
      }
    );

  return {
    equations: nextEqs,
    sections: sections.map(s => ({ ...s, body: replaceEqRefs(s.body) })),
    abstract: replaceEqRefs(abstractText),
  };
}

export function validateLatexExpression(latex: string): {
  valid: boolean;
  reason?: string;
} {
  const trimmed = latex.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Equation expression is empty.' };
  }
  let balance = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '{' && trimmed[i - 1] !== '\\') balance++;
    if (ch === '}' && trimmed[i - 1] !== '\\') balance--;
    if (balance < 0) {
      return { valid: false, reason: 'Unmatched closing brace `}` in LaTeX.' };
    }
  }
  if (balance !== 0) {
    return { valid: false, reason: 'Unclosed `{` brace in LaTeX.' };
  }
  return { valid: true };
}

export function formatEquationReferencePhrase(
  eqNumber: number,
  profile: AcademicFormatProfile
): string {
  return profile.family === 'ieee' ? `(${eqNumber})` : `Equation (${eqNumber})`;
}
