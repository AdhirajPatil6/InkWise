import { ObjectPool, Service } from '@toeverything/infra';

import { PDF } from '../entities/pdf';

// One PDF document one worker.

export class PDFService extends Service {
  PDFs = new ObjectPool<string, PDF>({
    onDelete: pdf => {
      pdf.dispose();
    },
  });

  constructor() {
    super();
    this.disposables.push(() => {
      this.PDFs.clear();
    });
  }

  get(blobId: string) {
    return this.getWithLoader(blobId);
  }

  getWithLoader(
    key: string,
    fetchData?: () => Promise<ArrayBuffer | null>
  ) {
    let rc = this.PDFs.get(key);

    if (!rc) {
      rc = this.PDFs.put(
        key,
        this.framework.createEntity(PDF, { blobId: key, fetchData })
      );
    }

    return { pdf: rc.obj, release: rc.release };
  }
}
