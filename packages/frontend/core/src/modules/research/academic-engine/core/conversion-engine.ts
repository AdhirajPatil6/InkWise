import type {
  AcademicDocumentContent,
  ResearchReferenceObjectType,
} from '../../types';
import { synchronizeCitationsAndBibliography } from './reference-engine';
import type {
  AcademicFormatId,
  AcademicFormatProfile,
  AcademicStyleCustomization,
  FormatConversionResult,
} from './types';
import { buildDefaultStyleCustomization } from './typography-engine';

/**
 * Non-destructively converts an academic manuscript between formatting profiles
 * (e.g. Generic Academic -> IEEE Conference, IEEE -> APA 7), preserving all content
 * and reporting explicit warnings when metadata for the target standard is missing.
 */
export function convertDocumentFormat(
  content: AcademicDocumentContent,
  sourceFormatId: AcademicFormatId,
  targetProfile: AcademicFormatProfile,
  workspaceReferences: ResearchReferenceObjectType[] = []
): {
  nextContent: AcademicDocumentContent;
  nextStyle: AcademicStyleCustomization;
  report: FormatConversionResult;
} {
  const warnings: string[] = [];

  if (!content.authors || content.authors.length === 0) {
    warnings.push(
      `Target format "${targetProfile.displayName}" expects author metadata; add authors manually in Title & Authors.`
    );
  }
  if (
    targetProfile.titlePage.abstractHeadingStyle !== 'none' &&
    !content.abstract?.trim()
  ) {
    warnings.push(
      `Target format "${targetProfile.shortName}" expects an Abstract; original content preserved without fabricating one.`
    );
  }
  if (
    (targetProfile.family === 'ieee' || targetProfile.family === 'acm') &&
    (!content.indexTerms || content.indexTerms.length === 0)
  ) {
    warnings.push(
      `${targetProfile.titlePage.keywordsLabel} are empty and should be provided before submission.`
    );
  }
  if (targetProfile.titlePage.hasSeparateTitlePage) {
    warnings.push(
      `${targetProfile.shortName} uses a dedicated Title Page; preview it in Page Layout -> Title Page.`
    );
  }

  const nextStyle = buildDefaultStyleCustomization(targetProfile);

  // Re-generate formatted bibliography strings if workspace references match in-text keys
  const fullBody = [
    content.abstract ?? '',
    ...(content.sections ?? []).map(s => s.body ?? ''),
  ].join('\n');
  const synced = synchronizeCitationsAndBibliography(
    fullBody,
    workspaceReferences,
    targetProfile
  );

  const nextContent: AcademicDocumentContent = {
    ...content,
    references:
      synced.formattedReferences.length > 0
        ? synced.formattedReferences
        : content.references,
    formatting: {
      columnMode: nextStyle.columnCount >= 2 ? 'two' : 'single',
      fontFamily: nextStyle.fontFamily,
      fontSizePt: nextStyle.fontSizePt,
      lineSpacing: nextStyle.lineSpacing,
      paragraphSpacingPt: nextStyle.paragraphSpacingAfterPt,
      headingStyle:
        targetProfile.family === 'ieee'
          ? 'ieee_roman'
          : targetProfile.family === 'mla' || targetProfile.family === 'apa'
            ? 'plain'
            : 'numeric',
      pageSize: nextStyle.paperSize === 'a4' ? 'a4' : 'us-letter',
      marginTopInches: nextStyle.marginTopInches,
      marginBottomInches: nextStyle.marginBottomInches,
      marginLeftInches: nextStyle.marginLeftInches,
      marginRightInches: nextStyle.marginRightInches,
      figurePlacement:
        targetProfile.captions.allowedFigurePositions[0] === 'bottom-column'
          ? 'bottom'
          : targetProfile.captions.allowedFigurePositions[0] === 'inline'
            ? 'here'
            : 'top',
      tablePlacement: 'top',
    },
    academicStyle: nextStyle,
  };

  return {
    nextContent,
    nextStyle,
    report: {
      sourceFormatId,
      targetFormatId: targetProfile.id,
      warnings,
      preservedElements: {
        sections: content.sections?.length ?? 0,
        figures: content.figures?.length ?? 0,
        tables: content.tables?.length ?? 0,
        equations: content.equations?.length ?? 0,
        citations: synced.citedKeys.length,
        references: nextContent.references?.length ?? 0,
      },
    },
  };
}
