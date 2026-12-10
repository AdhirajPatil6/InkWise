import ava from 'ava';

import { DocumentArchitectService } from '../../plugins/research/services/document-architect.service';

function makeService() {
  return new DocumentArchitectService({
    copilot: { providers: { gemini: { apiKey: 'test-key' } } },
  } as any);
}

function makeJsonResponse(status: number, body: unknown): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

ava(
  'Catalog returns all 5 categories, 23 document types, and deterministic templates',
  t => {
    const svc = makeService();
    const catalog = svc.getTemplates();
    t.is(catalog.document_types.length, 23);
    t.true(catalog.templates.some(tpl => tpl.template_id === 'ieee'));
    t.true(catalog.templates.some(tpl => tpl.template_id === 'apa_7'));
    t.true(catalog.templates.some(tpl => tpl.template_id === 'mla_9'));
    t.true(catalog.templates.some(tpl => tpl.template_id === 'chicago'));
    t.true(
      catalog.templates.some(tpl => tpl.template_id === 'generic_academic')
    );
  }
);

ava(
  'Analyze maps sections via IEEE without changing author wording & flags missing Methodology/References',
  async t => {
    const svc = makeService();
    const p0 =
      'This paper studies adaptive congestion control in software-defined wireless sensor networks.';
    const p1 =
      'Prior work focuses solely on static threshold heuristics that degrade under bursty traffic.';
    const p2 =
      'Our experiments observed a 19% reduction in packet loss on simulated multi-hop topologies.';

    const rawText = [p0, p1, p2].join('\n\n');

    const mockFetch: typeof fetch = async () =>
      makeJsonResponse(200, {
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    recommended_document_type: 'research_paper',
                    type_confidence: 'high',
                    type_reason:
                      'Scholarly abstract and evaluation statements.',
                    topic: 'Adaptive Congestion Control',
                    central_objective: 'Reduce packet loss in SDWSNs',
                    detected_title: 'Adaptive Congestion Control in SDWSNs',
                    detected_authors: ['A. Researcher'],
                    detected_keywords: ['SDWSN', 'congestion control'],
                    classifications: [
                      {
                        unit_index: 0,
                        section_heading: 'Introduction',
                        heading_level: 1,
                        role: 'introduction',
                        block_type: 'paragraph',
                      },
                      {
                        unit_index: 1,
                        section_heading: 'Literature Review',
                        heading_level: 1,
                        role: 'related_work',
                        block_type: 'paragraph',
                      },
                      {
                        unit_index: 2,
                        section_heading: 'Results',
                        heading_level: 1,
                        role: 'results',
                        block_type: 'paragraph',
                      },
                    ],
                    completeness: [],
                    missing_questions: [],
                    repetitive_unit_indices: [],
                  }),
                },
              ],
            },
          },
        ],
      });

    const res: any = await svc.analyzeContent(
      {
        raw_text: rawText,
        mode: 'format',
        selection_mode: 'manual',
        document_type: 'research_paper',
        template: 'ieee',
      },
      mockFetch
    );

    t.is(res.document.template, 'ieee');
    t.is(res.document.sections.length, 3);
    t.is(res.document.sections[0].blocks[0].original_text, p0);
    t.is(res.document.sections[0].blocks[0].current_text, p0);
    t.is(res.document.sections[0].blocks[0].origin, 'author');
    t.is(res.document.sections[1].blocks[0].original_text, p1);
    t.is(res.document.sections[2].blocks[0].original_text, p2);
    t.is(res.document.references.length, 0);

    const methodology = res.validation.completeness.find(
      (c: any) => c.section === 'Methodology'
    );
    t.is(methodology?.status, 'Missing');
    const refs = res.validation.completeness.find(
      (c: any) => c.section === 'References'
    );
    t.is(refs?.status, 'Missing');
  }
);

ava(
  'Suggestions stay pending without mutating document and Export emits real PDF, DOCX, and Markdown excluding pending AI text',
  async t => {
    const svc = makeService();
    const base = svc.buildStructure({
      raw_text:
        '# Distributed Fault Tolerance Study\n\n## Introduction\nThe proposed system uses machine learning to analyze data and gives results which helps users understand the information.',
      document_type: 'research_paper',
      template: 'ieee',
    });

    const originalBlock = base.document.sections[0].blocks[0];
    const pendingPhrase = 'UNIQUE_PENDING_AI_SUGGESTION_TEXT_SHOULD_NOT_EXPORT';

    const sugFetch: typeof fetch = async () =>
      makeJsonResponse(200, {
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    suggestions: [
                      {
                        block_id: originalBlock.block_id,
                        section_id: base.document.sections[0].section_id,
                        category: 'writing',
                        title: 'Improve clarity',
                        reason: 'Tighten phrasing while keeping exact meaning.',
                        suggested_text: pendingPhrase,
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      });

    const { suggestions } = await svc.generateSuggestions(
      { document: base.document, focus: 'all' },
      sugFetch
    );
    t.true(
      suggestions.some(
        s => s.suggested_text === pendingPhrase && s.status === 'pending'
      )
    );
    // Original block in document remains unchanged
    t.is(
      base.document.sections[0].blocks[0].current_text,
      originalBlock.original_text
    );

    // Attach pending suggestion directly to block to verify exporter ignores unaccepted suggestions
    base.document.sections[0].blocks[0].suggestions = suggestions;

    const mdExport = await svc.exportDocument({
      document: base.document,
      format: 'md',
    });
    const mdText = mdExport.buffer.toString('utf-8');
    t.true(mdText.includes(originalBlock.original_text));
    t.false(mdText.includes(pendingPhrase));

    const pdfExport = await svc.exportDocument({
      document: base.document,
      format: 'pdf',
    });
    t.is(pdfExport.mimeType, 'application/pdf');
    t.is(pdfExport.buffer.slice(0, 4).toString('utf-8'), '%PDF');

    const docxExport = await svc.exportDocument({
      document: base.document,
      format: 'docx',
    });
    t.true(docxExport.fileName.endsWith('.docx'));
    // DOCX is a ZIP archive starting with PK\x03\x04
    t.is(docxExport.buffer[0], 0x50);
    t.is(docxExport.buffer[1], 0x4b);
  }
);

ava(
  'Long document chunking preserves exact sequential order across chunks & handles 429/503 gracefully',
  async t => {
    const svc = makeService();
    const paragraphs = Array.from(
      { length: 45 },
      (_, i) => `Author paragraph number ${i} with unique marker P_${i}.`
    );
    const longText = paragraphs.join('\n\n');

    let calls = 0;
    const chunkFetch: typeof fetch = async () => {
      const startIdx = calls * 40;
      const endIdx = Math.min(45, startIdx + 40);
      calls += 1;
      const classifications = [];
      for (let i = startIdx; i < endIdx; i++) {
        classifications.push({
          unit_index: i,
          section_heading: i < 20 ? 'Part One' : 'Part Two',
          heading_level: 1,
          role: 'body',
          block_type: 'paragraph',
        });
      }
      return makeJsonResponse(200, {
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    recommended_document_type: 'technical_report',
                    type_confidence: 'high',
                    type_reason: 'Technical sections',
                    topic: 'Long doc',
                    central_objective: 'Preserve order',
                    detected_title: 'Long Sequential Report',
                    detected_authors: [],
                    detected_keywords: [],
                    classifications,
                    completeness: [],
                    missing_questions: [],
                    repetitive_unit_indices: [],
                  }),
                },
              ],
            },
          },
        ],
      });
    };

    const res: any = await svc.analyzeContent(
      {
        raw_text: longText,
        mode: 'format',
        selection_mode: 'auto_detect',
      },
      chunkFetch
    );
    t.is(calls, 2);
    const flatBlocks = res.document.sections.flatMap((s: any) => s.blocks);
    t.is(flatBlocks.length, 45);
    t.is(flatBlocks[0].original_text, paragraphs[0]);
    t.is(flatBlocks[44].original_text, paragraphs[44]);

    await t.throwsAsync(
      () =>
        svc.analyzeContent(
          { raw_text: 'Short text for rate limit', mode: 'format' },
          async () => makeJsonResponse(429, { error: 'rate limit' })
        ),
      { message: /rate limit/i }
    );

    await t.throwsAsync(
      () =>
        svc.analyzeContent(
          { raw_text: 'Short text for outage', mode: 'format' },
          async () => makeJsonResponse(503, { error: 'unavailable' })
        ),
      { message: /unavailable/i }
    );
  }
);
