import type { QuestionBlock } from "./lesson-document";

export type NumericResponseResult = "empty" | "invalid" | "correct" | "incorrect";
export type QuestionGradeStatus = NumericResponseResult | "unconfigured";

export type QuestionResponse =
  | { questionType: "numeric"; raw: string }
  | { questionType: "single-choice"; optionId: string | null }
  | { questionType: "multiple-select"; optionIds: string[] }
  | { questionType: "algebraic-expression"; raw: string };

export type QuestionGrade = {
  status: QuestionGradeStatus;
  feedback: string;
  normalizedValue?: number;
  normalizedExpression?: string;
};

export type ParsedAlgebraicExpression = Readonly<{
  /** Expanded, sorted polynomial with reduced rational coefficients. */
  canonical: string;
  variables: readonly string[];
}>;

/** Resource limits are part of the persisted algebraic-answer contract. */
export const ALGEBRAIC_EXPRESSION_LIMITS = Object.freeze({
  maxCharacters: 512,
  maxTokens: 512,
  maxNestingDepth: 24,
  maxExponent: 20,
  maxTotalDegree: 20,
  maxExpandedTerms: 512,
  maxCoefficientDigits: 256,
} as const);

const DECIMAL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const SIMPLE_FRACTION = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*\/\s*((?:\d+(?:\.\d*)?|\.\d+))$/;

export function parseNumericResponse(raw: string): number | null {
  const value = raw.trim().replace(/\u2212/g, "-");
  if (!value) return null;
  if (DECIMAL_NUMBER.test(value)) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const fraction = SIMPLE_FRACTION.exec(value);
  if (!fraction) return null;
  const numerator = Number(fraction[1]);
  const denominator = Number(fraction[2]);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  const parsed = numerator / denominator;
  return Number.isFinite(parsed) ? parsed : null;
}

const BIGINT_ZERO = BigInt(0);
const BIGINT_ONE = BigInt(1);

type Rational = Readonly<{ numerator: bigint; denominator: bigint }>;
type Polynomial = Map<string, Rational>;
type AlgebraTokenKind =
  | "number"
  | "variable"
  | "+"
  | "-"
  | "*"
  | "/"
  | "^"
  | "("
  | ")"
  | "end";
type AlgebraToken = Readonly<{ kind: AlgebraTokenKind; value?: string }>;

class AlgebraicParseFailure extends Error {}

const failAlgebraicParse = (): never => {
  throw new AlgebraicParseFailure();
};

const bigintDigits = (value: bigint) => {
  const text = value.toString();
  return text[0] === "-" ? text.length - 1 : text.length;
};

const absoluteBigint = (value: bigint) => value < BIGINT_ZERO ? -value : value;

const greatestCommonDivisor = (left: bigint, right: bigint) => {
  let a = absoluteBigint(left);
  let b = absoluteBigint(right);
  while (b !== BIGINT_ZERO) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a;
};

const createRational = (numerator: bigint, denominator = BIGINT_ONE): Rational => {
  if (denominator === BIGINT_ZERO) return failAlgebraicParse();
  if (numerator === BIGINT_ZERO) return { numerator: BIGINT_ZERO, denominator: BIGINT_ONE };
  const sign = denominator < BIGINT_ZERO ? -BIGINT_ONE : BIGINT_ONE;
  const divisor = greatestCommonDivisor(numerator, denominator);
  const reducedNumerator = (numerator / divisor) * sign;
  const reducedDenominator = (denominator / divisor) * sign;
  if (
    bigintDigits(reducedNumerator) > ALGEBRAIC_EXPRESSION_LIMITS.maxCoefficientDigits
    || bigintDigits(reducedDenominator) > ALGEBRAIC_EXPRESSION_LIMITS.maxCoefficientDigits
  ) return failAlgebraicParse();
  return { numerator: reducedNumerator, denominator: reducedDenominator };
};

const addRationals = (left: Rational, right: Rational) => createRational(
  left.numerator * right.denominator + right.numerator * left.denominator,
  left.denominator * right.denominator,
);

const multiplyRationals = (left: Rational, right: Rational) => createRational(
  left.numerator * right.numerator,
  left.denominator * right.denominator,
);

const divideRationals = (left: Rational, right: Rational) => createRational(
  left.numerator * right.denominator,
  left.denominator * right.numerator,
);

const negateRational = (value: Rational): Rational => ({
  numerator: -value.numerator,
  denominator: value.denominator,
});

const parseMonomialKey = (key: string) => {
  const powers = new Map<string, number>();
  if (!key) return powers;
  key.split(";").forEach((part) => {
    const [variable, exponent] = part.split(":");
    powers.set(variable, Number(exponent));
  });
  return powers;
};

const createMonomialKey = (powers: ReadonlyMap<string, number>) => [...powers]
  .filter(([, exponent]) => exponent > 0)
  .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
  .map(([variable, exponent]) => `${variable}:${exponent}`)
  .join(";");

const monomialDegree = (key: string) => [...parseMonomialKey(key).values()]
  .reduce((total, exponent) => total + exponent, 0);

const multiplyMonomials = (left: string, right: string) => {
  const powers = parseMonomialKey(left);
  parseMonomialKey(right).forEach((exponent, variable) => {
    powers.set(variable, (powers.get(variable) ?? 0) + exponent);
  });
  const degree = [...powers.values()].reduce((total, exponent) => total + exponent, 0);
  if (degree > ALGEBRAIC_EXPRESSION_LIMITS.maxTotalDegree) return failAlgebraicParse();
  return createMonomialKey(powers);
};

const setPolynomialTerm = (
  polynomial: Polynomial,
  monomial: string,
  coefficient: Rational,
) => {
  if (coefficient.numerator === BIGINT_ZERO) polynomial.delete(monomial);
  else polynomial.set(monomial, coefficient);
  if (polynomial.size > ALGEBRAIC_EXPRESSION_LIMITS.maxExpandedTerms) return failAlgebraicParse();
};

const constantPolynomial = (value: Rational): Polynomial => {
  const polynomial: Polynomial = new Map();
  setPolynomialTerm(polynomial, "", value);
  return polynomial;
};

const variablePolynomial = (variable: string): Polynomial => new Map([
  [`${variable}:1`, createRational(BIGINT_ONE)],
]);

const addPolynomials = (left: Polynomial, right: Polynomial): Polynomial => {
  const result = new Map(left);
  right.forEach((coefficient, monomial) => {
    setPolynomialTerm(
      result,
      monomial,
      addRationals(result.get(monomial) ?? createRational(BIGINT_ZERO), coefficient),
    );
  });
  return result;
};

const negatePolynomial = (polynomial: Polynomial): Polynomial => new Map(
  [...polynomial].map(([monomial, coefficient]) => [monomial, negateRational(coefficient)]),
);

const multiplyPolynomials = (left: Polynomial, right: Polynomial): Polynomial => {
  const result: Polynomial = new Map();
  left.forEach((leftCoefficient, leftMonomial) => {
    right.forEach((rightCoefficient, rightMonomial) => {
      const monomial = multiplyMonomials(leftMonomial, rightMonomial);
      const coefficient = multiplyRationals(leftCoefficient, rightCoefficient);
      setPolynomialTerm(
        result,
        monomial,
        addRationals(result.get(monomial) ?? createRational(BIGINT_ZERO), coefficient),
      );
    });
  });
  return result;
};

const polynomialConstant = (polynomial: Polynomial): Rational | null => {
  if (polynomial.size === 0) return createRational(BIGINT_ZERO);
  if (polynomial.size !== 1) return null;
  return polynomial.get("") ?? null;
};

const dividePolynomialByConstant = (polynomial: Polynomial, divisor: Rational): Polynomial => {
  if (divisor.numerator === BIGINT_ZERO) return failAlgebraicParse();
  return new Map([...polynomial].map(([monomial, coefficient]) => [
    monomial,
    divideRationals(coefficient, divisor),
  ]));
};

const powerPolynomial = (polynomial: Polynomial, exponent: number): Polynomial => {
  let result = constantPolynomial(createRational(BIGINT_ONE));
  let factor = polynomial;
  let remaining = exponent;
  while (remaining > 0) {
    if (remaining % 2 === 1) result = multiplyPolynomials(result, factor);
    remaining = Math.floor(remaining / 2);
    if (remaining > 0) factor = multiplyPolynomials(factor, factor);
  }
  return result;
};

const parseDecimalRational = (raw: string) => {
  const [whole = "", fraction = ""] = raw.split(".");
  const digits = `${whole || "0"}${fraction}`;
  const denominator = fraction.length === 0
    ? BIGINT_ONE
    : BigInt(`1${"0".repeat(fraction.length)}`);
  return createRational(BigInt(digits), denominator);
};

const tokenizeAlgebraicExpression = (raw: string): AlgebraToken[] => {
  const normalized = raw
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/[\u00d7\u00b7\u2219]/g, "*")
    .replace(/\u00f7/g, "/")
    .toLowerCase();
  if (!normalized.trim() || normalized.length > ALGEBRAIC_EXPRESSION_LIMITS.maxCharacters) {
    return failAlgebraicParse();
  }

  const tokens: AlgebraToken[] = [];
  let index = 0;
  const push = (token: AlgebraToken) => {
    tokens.push(token);
    if (tokens.length > ALGEBRAIC_EXPRESSION_LIMITS.maxTokens) return failAlgebraicParse();
  };

  while (index < normalized.length) {
    const character = normalized[index];
    if (/\s/.test(character)) {
      index += 1;
      continue;
    }
    if (/\d|\./.test(character)) {
      const start = index;
      let decimalPoints = 0;
      let digits = 0;
      while (index < normalized.length && /\d|\./.test(normalized[index])) {
        if (normalized[index] === ".") decimalPoints += 1;
        else digits += 1;
        index += 1;
      }
      if (decimalPoints > 1 || digits === 0) return failAlgebraicParse();
      push({ kind: "number", value: normalized.slice(start, index) });
      continue;
    }
    if (/[a-z]/.test(character)) {
      push({ kind: "variable", value: character });
      index += 1;
      continue;
    }
    if (["+", "-", "*", "/", "^", "(", ")"].includes(character)) {
      push({ kind: character as AlgebraTokenKind });
      index += 1;
      continue;
    }
    return failAlgebraicParse();
  }
  tokens.push({ kind: "end" });
  return tokens;
};

class AlgebraicExpressionParser {
  private position = 0;
  private nestingDepth = 0;

  constructor(private readonly tokens: readonly AlgebraToken[]) {}

  parse(): Polynomial {
    const polynomial = this.parseSum();
    if (this.peek().kind !== "end") return failAlgebraicParse();
    return polynomial;
  }

  private peek() {
    return this.tokens[this.position] ?? { kind: "end" as const };
  }

  private take(kind: AlgebraTokenKind) {
    if (this.peek().kind !== kind) return failAlgebraicParse();
    const token = this.peek();
    this.position += 1;
    return token;
  }

  private parseSum(): Polynomial {
    let result = this.parseProduct();
    while (this.peek().kind === "+" || this.peek().kind === "-") {
      const operation = this.peek().kind;
      this.position += 1;
      const right = this.parseProduct();
      result = addPolynomials(result, operation === "+" ? right : negatePolynomial(right));
    }
    return result;
  }

  private parseProduct(): Polynomial {
    let result = this.parseUnary();
    while (true) {
      if (this.peek().kind === "*") {
        this.position += 1;
        result = multiplyPolynomials(result, this.parseUnary());
        continue;
      }
      if (this.peek().kind === "/") {
        this.position += 1;
        const divisor = polynomialConstant(this.parseUnary());
        if (divisor === null) return failAlgebraicParse();
        result = dividePolynomialByConstant(result, divisor);
        continue;
      }
      if (this.peek().kind === "variable" || this.peek().kind === "(") {
        result = multiplyPolynomials(result, this.parseUnary());
        continue;
      }
      break;
    }
    return result;
  }

  private parseUnary(): Polynomial {
    if (this.peek().kind === "+") {
      this.position += 1;
      return this.parseUnary();
    }
    if (this.peek().kind === "-") {
      this.position += 1;
      return negatePolynomial(this.parseUnary());
    }
    return this.parsePower();
  }

  private parsePower(): Polynomial {
    const base = this.parsePrimary();
    if (this.peek().kind !== "^") return base;
    this.position += 1;
    const exponent = this.take("number").value ?? "";
    if (!/^\d+$/.test(exponent)) return failAlgebraicParse();
    const value = Number(exponent);
    if (!Number.isSafeInteger(value) || value > ALGEBRAIC_EXPRESSION_LIMITS.maxExponent) {
      return failAlgebraicParse();
    }
    return powerPolynomial(base, value);
  }

  private parsePrimary(): Polynomial {
    const token = this.peek();
    if (token.kind === "number") {
      this.position += 1;
      return constantPolynomial(parseDecimalRational(token.value ?? ""));
    }
    if (token.kind === "variable") {
      this.position += 1;
      return variablePolynomial(token.value ?? "");
    }
    if (token.kind === "(") {
      this.position += 1;
      this.nestingDepth += 1;
      if (this.nestingDepth > ALGEBRAIC_EXPRESSION_LIMITS.maxNestingDepth) {
        return failAlgebraicParse();
      }
      const result = this.parseSum();
      this.take(")");
      this.nestingDepth -= 1;
      return result;
    }
    return failAlgebraicParse();
  }
}

const compareMonomials = (left: string, right: string) => {
  const degreeDifference = monomialDegree(right) - monomialDegree(left);
  if (degreeDifference !== 0) return degreeDifference;
  const leftPowers = parseMonomialKey(left);
  const rightPowers = parseMonomialKey(right);
  for (let code = 97; code <= 122; code += 1) {
    const variable = String.fromCharCode(code);
    const exponentDifference = (rightPowers.get(variable) ?? 0) - (leftPowers.get(variable) ?? 0);
    if (exponentDifference !== 0) return exponentDifference;
  }
  return 0;
};

const formatMonomial = (key: string) => [...parseMonomialKey(key)]
  .map(([variable, exponent]) => exponent === 1 ? variable : `${variable}^${exponent}`)
  .join("*");

const formatAbsoluteRational = (value: Rational) => {
  const numerator = absoluteBigint(value.numerator).toString();
  return value.denominator === BIGINT_ONE
    ? numerator
    : `${numerator}/${value.denominator.toString()}`;
};

const canonicalizePolynomial = (polynomial: Polynomial) => {
  if (polynomial.size === 0) return "0";
  return [...polynomial]
    .sort(([left], [right]) => compareMonomials(left, right))
    .map(([monomial, coefficient], index) => {
      const negative = coefficient.numerator < BIGINT_ZERO;
      const rational = formatAbsoluteRational(coefficient);
      const variablePart = formatMonomial(monomial);
      const magnitude = variablePart
        ? absoluteBigint(coefficient.numerator) === coefficient.denominator
          ? variablePart
          : `${rational}*${variablePart}`
        : rational;
      if (index === 0) return negative ? `-${magnitude}` : magnitude;
      return `${negative ? "-" : "+"}${magnitude}`;
    })
    .join("");
};

/**
 * Parses a deliberately small, non-evaluating algebra grammar into an exact
 * polynomial. It accepts decimal/integer constants, single-letter variables,
 * parentheses, +, -, explicit or implicit multiplication, division by an
 * expression that simplifies to a non-zero constant, and bounded whole-number
 * powers. Unsupported or over-limit input returns null.
 */
export function parseAlgebraicExpression(raw: string): ParsedAlgebraicExpression | null {
  if (typeof raw !== "string") return null;
  try {
    const polynomial = new AlgebraicExpressionParser(tokenizeAlgebraicExpression(raw)).parse();
    const variables = new Set<string>();
    polynomial.forEach((_coefficient, monomial) => {
      parseMonomialKey(monomial).forEach((_exponent, variable) => variables.add(variable));
    });
    return Object.freeze({
      canonical: canonicalizePolynomial(polynomial),
      variables: Object.freeze([...variables].sort()),
    });
  } catch (error) {
    if (error instanceof AlgebraicParseFailure) return null;
    return null;
  }
}

export function areAlgebraicExpressionsEquivalent(left: string, right: string): boolean {
  const parsedLeft = parseAlgebraicExpression(left);
  const parsedRight = parseAlgebraicExpression(right);
  return parsedLeft !== null
    && parsedRight !== null
    && parsedLeft.canonical === parsedRight.canonical;
}

const correctFeedback = (block: QuestionBlock) =>
  block.correctFeedback.trim() || "Your answer is correct.";

const incorrectFeedback = (block: QuestionBlock) =>
  block.incorrectFeedback.trim() || "Review the question and try again.";

const hasCompleteChoiceOptions = (block: Extract<QuestionBlock, { options: unknown }>) =>
  block.options.length >= 2
  && block.options.length <= 8
  && block.options.every((option) => option.label.trim().length > 0);

export function questionCanBeGraded(block: QuestionBlock): boolean {
  if (block.reviewStatus !== "reviewed") return false;
  if (!block.correctFeedback.trim() || !block.incorrectFeedback.trim()) return false;
  if (block.questionType === "numeric") {
    return block.answer !== null
      && block.tolerance !== null
      && Number.isFinite(block.answer)
      && Number.isFinite(block.tolerance)
      && block.tolerance >= 0
      && (block.alternativeAnswers?.every(Number.isFinite) ?? true);
  }
  if (block.questionType === "single-choice") {
    return hasCompleteChoiceOptions(block)
      && block.correctOptionId !== null
      && block.options.some((option) => option.id === block.correctOptionId);
  }
  if (block.questionType === "multiple-select") {
    const correctOptionIds = new Set(block.correctOptionIds);
    return hasCompleteChoiceOptions(block)
      && block.correctOptionIds.length > 0
      && correctOptionIds.size === block.correctOptionIds.length
      && block.correctOptionIds.every((optionId) => block.options.some((option) => option.id === optionId));
  }
  return typeof block.answer === "string"
    && block.answer.trim().length > 0
    && parseAlgebraicExpression(block.answer) !== null;
}

export function gradeQuestion(block: QuestionBlock, response: QuestionResponse): QuestionGrade {
  if (block.questionType === "numeric") {
    if (response.questionType !== "numeric") {
      return { status: "invalid", feedback: "This response does not match the question type." };
    }
    if (!questionCanBeGraded(block)) {
      return { status: "unconfigured", feedback: "This question needs a reviewed answer before it can be checked." };
    }
    const raw = response.raw;
    if (typeof raw !== "string") return { status: "invalid", feedback: "Enter a valid numeric response." };
    if (!raw.trim()) return { status: "empty", feedback: "Enter an answer before checking." };
    const value = parseNumericResponse(raw);
    if (value === null) return { status: "invalid", feedback: "Use a number or simple fraction, such as -2, 0.5, 1/2, or 3e2." };
    const acceptedAnswers = [block.answer!, ...(block.alternativeAnswers ?? [])];
    const tolerance = block.tolerance!;
    const isCorrect = acceptedAnswers.some((answer) => {
      const boundaryGuard = Number.EPSILON * Math.max(1, Math.abs(value), Math.abs(answer)) * 4;
      return Math.abs(value - answer) <= tolerance + boundaryGuard;
    });
    return {
      status: isCorrect ? "correct" : "incorrect",
      feedback: isCorrect ? correctFeedback(block) : incorrectFeedback(block),
      normalizedValue: value,
    };
  }

  if (block.questionType === "single-choice") {
    if (response.questionType !== "single-choice") {
      return { status: "invalid", feedback: "This response does not match the question type." };
    }
    if (!questionCanBeGraded(block)) {
      return { status: "unconfigured", feedback: "This question needs reviewed choices and a correct answer before it can be checked." };
    }
    if (response.optionId === null) return { status: "empty", feedback: "Choose one answer before checking." };
    const selected = block.options.find((option) => option.id === response.optionId);
    if (!selected) return { status: "invalid", feedback: "That option is no longer available. Choose one of the displayed answers." };
    const isCorrect = selected.id === block.correctOptionId;
    return {
      status: isCorrect ? "correct" : "incorrect",
      feedback: isCorrect
        ? correctFeedback(block)
        : selected.feedback?.trim() || incorrectFeedback(block),
    };
  }

  if (block.questionType === "multiple-select") {
    if (response.questionType !== "multiple-select") {
      return { status: "invalid", feedback: "This response does not match the question type." };
    }
    if (!questionCanBeGraded(block)) {
      return { status: "unconfigured", feedback: "This question needs reviewed choices and a complete answer key before it can be checked." };
    }
    if (!Array.isArray(response.optionIds)) {
      return { status: "invalid", feedback: "Choose from the displayed answers." };
    }
    if (response.optionIds.length === 0) return { status: "empty", feedback: "Choose at least one answer before checking." };
    const selectedIds = new Set(response.optionIds);
    if (
      selectedIds.size !== response.optionIds.length
      || response.optionIds.some((optionId) => typeof optionId !== "string" || !block.options.some((option) => option.id === optionId))
    ) {
      return { status: "invalid", feedback: "One or more selected options are no longer available. Choose from the displayed answers." };
    }
    const correctIds = new Set(block.correctOptionIds);
    const isCorrect = selectedIds.size === correctIds.size
      && [...selectedIds].every((optionId) => correctIds.has(optionId));
    const targetedFeedback = block.options.find((option) =>
      selectedIds.has(option.id) && !correctIds.has(option.id) && option.feedback?.trim(),
    )?.feedback?.trim();
    return {
      status: isCorrect ? "correct" : "incorrect",
      feedback: isCorrect ? correctFeedback(block) : targetedFeedback || incorrectFeedback(block),
    };
  }

  if (response.questionType !== "algebraic-expression") {
    return { status: "invalid", feedback: "This response does not match the question type." };
  }
  if (!questionCanBeGraded(block)) {
    return { status: "unconfigured", feedback: "This question needs a reviewed algebraic answer before it can be checked." };
  }
  if (typeof response.raw !== "string") {
    return { status: "invalid", feedback: "Enter a valid algebraic expression." };
  }
  if (!response.raw.trim()) return { status: "empty", feedback: "Enter an expression before checking." };
  const parsed = parseAlgebraicExpression(response.raw);
  if (parsed === null) {
    return {
      status: "invalid",
      feedback: "Use numbers, single-letter variables, parentheses, +, -, multiplication, division by constants, and whole-number powers.",
    };
  }
  const answer = parseAlgebraicExpression(block.answer!);
  const isCorrect = answer !== null && parsed.canonical === answer.canonical;
  return {
    status: isCorrect ? "correct" : "incorrect",
    feedback: isCorrect ? correctFeedback(block) : incorrectFeedback(block),
    normalizedExpression: parsed.canonical,
  };
}

export function evaluateNumericResponse(
  raw: string,
  answer: number,
  tolerance: number,
): NumericResponseResult {
  if (!raw.trim()) return "empty";
  const parsed = parseNumericResponse(raw);
  if (parsed === null) return "invalid";
  const boundaryGuard = Number.EPSILON * Math.max(1, Math.abs(parsed), Math.abs(answer)) * 4;
  return Math.abs(parsed - answer) <= tolerance + boundaryGuard ? "correct" : "incorrect";
}
