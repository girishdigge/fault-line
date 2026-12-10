// The one renderer for fixed statements (V2-D§13). Each statement is its own block element whose only content is the
// statement text, so it forms a complete, separate text block: no heading, prefix or suffix is ever merged into it.
import { FIXED_STATEMENTS, matchFixedStatement, statementText, type FixedStatementId } from "../../../shared/explore/statements";

type Tag = "p" | "li" | "div" | "span";
export interface FixedStatementProps {
  id: FixedStatementId;
  /** Placeholder values; required for templates (FS-15, FS-17, FS-19), rejected for plain statements. */
  values?: Readonly<Record<string, string | number>>;
  /** "span" only inside phrasing content (for example a button), and only with a block display class. */
  as?: Tag;
  className?: string;
  testId?: string;
}
export function FixedStatement({ id, values, as: Tag = "p", className, testId }: FixedStatementProps) {
  if (!Object.hasOwn(FIXED_STATEMENTS, id)) throw new Error(`unknown fixed statement ${id}`);
  return <Tag data-fixed-statement={id} className={className} data-testid={testId}>{statementText(id, values)}</Tag>;
}
/**
 * Renders a server-returned caveat or note. A catalogue statement goes through FixedStatement; any other text is shown
 * verbatim in a block of its own. Text is never rewritten.
 */
export function StatementText({ text, as: Tag = "p", className }: { text: string; as?: Tag; className?: string }) {
  const m = matchFixedStatement(text);
  if (m) return <FixedStatement id={m.id} {...(m.values ? { values: m.values } : {})} as={Tag} {...(className ? { className } : {})} />;
  return <Tag className={className}>{text}</Tag>;
}
