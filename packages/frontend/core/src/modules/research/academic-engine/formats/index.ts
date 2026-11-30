import { CitationStyleType, ResearchTemplateType } from '../../types';
import type { AcademicFormatId, AcademicFormatProfile } from '../core/types';
import { ACM_SIGCONF_PROFILE } from './acm';
import { APA_7_PROFESSIONAL_PROFILE, APA_7_STUDENT_PROFILE } from './apa';
import {
  CHICAGO_AUTHOR_DATE_PROFILE,
  CHICAGO_NOTES_PROFILE,
} from './chicago';
import { GENERIC_ACADEMIC_PROFILE } from './generic';
import { IEEE_CONFERENCE_PROFILE, IEEE_JOURNAL_PROFILE } from './ieee';
import { MLA_9_PROFILE } from './mla';
import { SPRINGER_LNCS_PROFILE } from './springer';

export {
  ACM_SIGCONF_PROFILE,
  APA_7_PROFESSIONAL_PROFILE,
  APA_7_STUDENT_PROFILE,
  CHICAGO_AUTHOR_DATE_PROFILE,
  CHICAGO_NOTES_PROFILE,
  GENERIC_ACADEMIC_PROFILE,
  IEEE_CONFERENCE_PROFILE,
  IEEE_JOURNAL_PROFILE,
  MLA_9_PROFILE,
  SPRINGER_LNCS_PROFILE,
};

export const ACADEMIC_FORMAT_PROFILES: Record<
  AcademicFormatId,
  AcademicFormatProfile
> = {
  ieee_conference: IEEE_CONFERENCE_PROFILE,
  ieee_journal: IEEE_JOURNAL_PROFILE,
  apa_7_student: APA_7_STUDENT_PROFILE,
  apa_7_professional: APA_7_PROFESSIONAL_PROFILE,
  mla_9: MLA_9_PROFILE,
  chicago_notes: CHICAGO_NOTES_PROFILE,
  chicago_author_date: CHICAGO_AUTHOR_DATE_PROFILE,
  acm_sigconf: ACM_SIGCONF_PROFILE,
  springer_lncs: SPRINGER_LNCS_PROFILE,
  generic_academic: GENERIC_ACADEMIC_PROFILE,
};

export const ACADEMIC_FORMAT_LIST: AcademicFormatProfile[] = Object.values(
  ACADEMIC_FORMAT_PROFILES
);

/** Resolve full formatting profile from explicit formatId or legacy ResearchTemplateType + CitationStyleType. */
export function resolveAcademicProfile(
  formatId?: AcademicFormatId | null,
  templateType?: ResearchTemplateType,
  citationStyle?: CitationStyleType
): AcademicFormatProfile {
  if (formatId && ACADEMIC_FORMAT_PROFILES[formatId]) {
    return ACADEMIC_FORMAT_PROFILES[formatId];
  }
  if (templateType === ResearchTemplateType.ieee_conference) {
    return IEEE_CONFERENCE_PROFILE;
  }
  if (templateType === ResearchTemplateType.ieee_journal) {
    return IEEE_JOURNAL_PROFILE;
  }
  if (citationStyle === CitationStyleType.apa) {
    return APA_7_PROFESSIONAL_PROFILE;
  }
  if (citationStyle === CitationStyleType.mla) {
    return MLA_9_PROFILE;
  }
  if (citationStyle === CitationStyleType.chicago) {
    return CHICAGO_NOTES_PROFILE;
  }
  return GENERIC_ACADEMIC_PROFILE;
}
