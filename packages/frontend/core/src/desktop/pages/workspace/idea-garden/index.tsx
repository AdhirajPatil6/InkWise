import { useI18n } from '@affine/i18n';
import {
  ViewBody,
  ViewHeader,
  ViewIcon,
  ViewTitle,
} from '../../../../modules/workbench';
import { GardenCanvas } from './garden-canvas';
import * as styles from './idea-garden.css';

export const IdeaGardenPage = () => {
  const t = useI18n();

  return (
    <>
      <ViewTitle title="Idea Garden" />
      <ViewIcon icon="edgeless" />
      <ViewHeader>
        <div className={styles.header}>
          <h2>Idea Garden</h2>
        </div>
      </ViewHeader>
      <ViewBody>
        <div className={styles.body}>
          <GardenCanvas />
        </div>
      </ViewBody>
    </>
  );
};

export const Component = () => {
  return <IdeaGardenPage />;
};
