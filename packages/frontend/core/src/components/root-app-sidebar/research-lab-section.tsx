import { CollapsibleSection } from '@affine/core/desktop/components/navigation-panel';
import { MenuItem, MenuLinkItem } from '@affine/core/modules/app-sidebar/views';
import {
  CitationStyleType,
  ResearchService,
  ResearchTemplateType,
} from '@affine/core/modules/research';
import { WorkbenchService } from '@affine/core/modules/workbench';
import {
  AiOutlineIcon,
  BookmarkIcon,
  ExperimentIcon,
  PageIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';

const RESEARCH_NAV_ITEMS = [
  {
    label: 'Document Architect',
    to: '/research/architect',
    icon: <AiOutlineIcon />,
  },
  {
    label: 'Deep Insights',
    to: '/research/insights',
    icon: <ExperimentIcon />,
  },
];

export const ResearchLabSidebarSection = () => {
  const location = useLocation();
  const pathname = location.pathname;
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;
  const documents = useLiveData(researchService.documents$);
  const [openingEditor, setOpeningEditor] = useState(false);

  const isReaderActive = useMemo(
    () => pathname.startsWith('/research/reader'),
    [pathname]
  );

  const handleOpenPageEditor = useCallback(async () => {
    if (openingEditor) return;
    setOpeningEditor(true);
    try {
      const existing =
        documents.length > 0
          ? documents
          : await researchService.listDocuments();
      if (existing.length > 0) {
        const target = existing[0];
        workbench.openDoc(target.docId || target.id);
        workbench.openSidebar();
        return;
      }
      const created = await researchService.createDocument({
        title: 'Untitled IEEE Paper',
        templateType: ResearchTemplateType.ieee_conference,
        citationStyle: CitationStyleType.ieee,
      });
      workbench.openDoc(created.docId);
      workbench.openSidebar();
    } finally {
      setOpeningEditor(false);
    }
  }, [documents, openingEditor, researchService, workbench]);

  return (
    <CollapsibleSection path={['research-lab']} title="RESEARCH LAB">
      {RESEARCH_NAV_ITEMS.map(item => {
        const active =
          pathname === item.to || pathname.startsWith(`${item.to}/`);
        return (
          <MenuLinkItem
            key={item.to}
            icon={item.icon}
            active={active}
            to={item.to}
          >
            {item.label}
          </MenuLinkItem>
        );
      })}
      <MenuItem
        icon={<PageIcon />}
        active={pathname.startsWith('/research/studio')}
        onClick={() => void handleOpenPageEditor()}
      >
        Writing Studio
      </MenuItem>
      {isReaderActive ? (
        <MenuLinkItem icon={<BookmarkIcon />} active to={pathname}>
          Paper Reader
        </MenuLinkItem>
      ) : null}
    </CollapsibleSection>
  );
};
