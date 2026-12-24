import { FIELDS } from "@/helpers/matchFilterNames";
import type { FieldType } from "@/types/MatchFilterTypes";
import { MATCH_FILTER_FIELDS } from "@spotify-to-plex/shared-utils/validation/matchFilterFields";
import ChoicePopup from "./ChoicePopup";

const CHOICES = MATCH_FILTER_FIELDS.map(value => ({ value, ...FIELDS[value] }));

type Props = {
    readonly anchor: HTMLElement
    readonly onChoose: (field: FieldType) => void
    readonly onClose: () => void
}

/** What a new comparison is about. */
export default function FieldSelectorPopup(props: Props) {
    return <ChoicePopup title="Add: what to compare" choices={CHOICES} {...props} />;
}
