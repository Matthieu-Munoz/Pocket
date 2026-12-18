// What the drawers' guard sees (drawer-scan.ts): the cases it missed when it
// went by file names and by a chip's line breaks (owner round 3, item 2).
import { describe, expect, it } from "vitest";
import { scanDrawers } from "./drawer-scan";

const SHEET = {
  file: "ui/system/FormSheet.tsx",
  text: `import { ModalBottomSheet } from "@expo/ui/jetpack-compose";
export function FormSheet({ title, action, children }) {
  return <ModalBottomSheet><Text>{title}</Text>{children}{action()}</ModalBottomSheet>;
}`,
};
const CHIP = {
  file: "ui/system/Chip.tsx",
  text: `export function Chip({ label, wrap }) {
  return <Text numberOfLines={wrap ? undefined : 1}>{label}</Text>;
}`,
};
const scan = (file: string, text: string, ...more: (typeof SHEET)[]) =>
  scanDrawers([SHEET, CHIP, { file, text }, ...more]);

describe("scanDrawers", () => {
  it("reads a sheet defined in a screen's file, not the screen", () => {
    const found = scan(
      "ui/setup/steps/PotsStep.tsx",
      `import { FormSheet } from "../../system/FormSheet";
export function PotsStep() {
  return <View><Text numberOfLines={1}>On the screen</Text><PotSheet /></View>;
}
function PotSheet() {
  return <FormSheet title="Poche"><Text numberOfLines={2}>In the sheet</Text></FormSheet>;
}`,
    );
    expect(found.clamps).toEqual([
      "ui/setup/steps/PotsStep.tsx PotSheet: numberOfLines={2}",
    ]);
    expect(found.drawers).toContain("ui/setup/steps/PotsStep.tsx PotSheet");
    expect(found.drawers).not.toContain("ui/setup/steps/PotsStep.tsx PotsStep");
  });

  it("reads a dialog a screen opens in its own body", () => {
    const found = scan(
      "ui/close/CloseScreen.tsx",
      `import { AlertDialog, Text as ComposeText } from "@expo/ui/jetpack-compose";
export function CloseScreen() {
  return <View><Text numberOfLines={1}>Row</Text>
    <AlertDialog><ComposeText maxLines={1}>Rouvrir</ComposeText></AlertDialog></View>;
}`,
    );
    expect(found.clamps).toEqual([
      "ui/close/CloseScreen.tsx CloseScreen: maxLines={1}",
    ]);
  });

  it("follows what a drawer renders: helpers, other files, local values", () => {
    const found = scan(
      "ui/home/HomeSheets.tsx",
      `import { FormSheet } from "@/ui/system/FormSheet";
import { Row } from "./Row";
import { Far } from "./parts";
export function ValidateSheet() {
  const note = <Text ellipsizeMode="tail">Note</Text>;
  const rows = () => [1].map(() => <Row />);
  return <FormSheet title="Valider" action={() => <Far />}>{note}{rows()}</FormSheet>;
}`,
      {
        file: "ui/home/Row.tsx",
        text: `export const Row = () => <Text numberOfLines={1}>Row</Text>;
export const Unused = () => <Text numberOfLines={9}>Not in a drawer</Text>;`,
      },
      { file: "ui/home/parts/index.tsx", text: `export { Far } from "./Far";` },
      {
        file: "ui/home/parts/Far.tsx",
        text: `export function Far() { return <Text numberOfLines={3}>Far</Text>; }`,
      },
    );
    expect(found.clamps).toEqual([
      'ui/home/HomeSheets.tsx ValidateSheet: ellipsizeMode="tail"',
      "ui/home/Row.tsx Row: numberOfLines={1}",
      "ui/home/parts/Far.tsx Far: numberOfLines={3}",
    ]);
  });

  it("wants `wrap` on every chip, one-line and in a helper's too", () => {
    const found = scan(
      "ui/add/TagSheet.tsx",
      `import { FormSheet } from "../system/FormSheet";
import { Chip } from "../system/Chip";
export function TagSheet() {
  return <FormSheet title="T"><Chip label="a" /><Chip label="b" wrap /><Tag />
    <Chip label="c" wrap={false} /><Chip
      label="d"
      wrap
    /></FormSheet>;
}
function Tag() { return <Chip label="in a helper" onPress={() => {}} />; }
export function OnScreen() { return <Chip label="on a screen" />; }`,
    );
    expect(found.chips).toEqual([
      'ui/add/TagSheet.tsx Tag: <Chip label="in a helper" onPress={() => {}} />',
      'ui/add/TagSheet.tsx TagSheet: <Chip label="a" />',
      'ui/add/TagSheet.tsx TagSheet: <Chip label="c" wrap={false} />',
    ]);
    expect(found.clamps).toEqual([]);
  });

  it("follows a helper's result kept in a value, and an alias", () => {
    const found = scan(
      "ui/add/RowsSheet.tsx",
      `import { memo } from "react";
import { FormSheet } from "../system/FormSheet";
function rows() { return <Text numberOfLines={1}>a</Text>; }
function Body() { return <Text numberOfLines={2}>b</Text>; }
const Fast = memo(Body);
export function RowsSheet() {
  const r = rows();
  return <FormSheet title="T">{r}<Fast /></FormSheet>;
}`,
    );
    expect(found.clamps).toEqual([
      "ui/add/RowsSheet.tsx Body: numberOfLines={2}",
      "ui/add/RowsSheet.tsx rows: numberOfLines={1}",
    ]);
  });

  it("takes a limit that is never one for none", () => {
    const found = scan(
      "ui/add/NameSheet.tsx",
      `import { FormSheet } from "../system/FormSheet";
export const NameSheet = () => <FormSheet title="T"><Text numberOfLines={undefined}>a</Text></FormSheet>;`,
    );
    expect(found.clamps).toEqual([]);
  });

  it("says where each native sheet is opened", () => {
    const found = scan(
      "ui/add/OwnSheet.tsx",
      `import { ModalBottomSheet } from "@expo/ui/jetpack-compose";
export const OwnSheet = () => <ModalBottomSheet />;`,
    );
    expect(found.sheets).toEqual([
      "ui/add/OwnSheet.tsx",
      "ui/system/FormSheet.tsx",
    ]);
  });
});
