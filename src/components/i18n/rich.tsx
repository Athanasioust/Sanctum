import { Fragment } from "react";

/**
 * A translated sentence with something other than plain text inside it: a bold
 * word, an icon, a badge. The dictionary keeps the whole sentence with a
 * `{name}` where the piece goes, so each language can put it where its grammar
 * wants it.
 *
 * `<Rich text={t("combat.pickerHint")} parts={{ icon: <Tag /> }} />`
 */
export function Rich({ text, parts }: { text: string; parts: Record<string, React.ReactNode> }) {
  return (
    <>
      {text.split(/(\{\w+\})/).map((piece, i) => {
        const name = /^\{(\w+)\}$/.exec(piece)?.[1];
        return <Fragment key={i}>{name && name in parts ? parts[name] : piece}</Fragment>;
      })}
    </>
  );
}
