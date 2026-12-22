'use client';

import { useState } from 'react';
import { Upload } from 'antd';
import type { UploadProps } from 'antd';

const { Dragger } = Upload;

interface DropZoneProps {
  accept?: string;
  uploading?: boolean;
  customRequest: NonNullable<UploadProps['customRequest']>;
}

export function DropZone({
  accept = '.pdf,.png,.jpg,.jpeg',
  uploading = false,
  customRequest,
}: DropZoneProps) {
  const [dragging, setDragging] = useState(false);

  return (
    <div className="docflow-dropzone">
      <Dragger
        accept={accept}
        multiple={false}
        showUploadList={false}
        customRequest={customRequest}
        disabled={uploading}
        onDrop={() => setDragging(false)}
      >
        <div
          onDragEnter={() => !uploading && setDragging(true)}
          onDragLeave={() => setDragging(false)}
          className={`sheet flex min-h-[14.5rem] flex-col items-center justify-center gap-2 px-6 transition-transform duration-200 select-none ${
            uploading ? 'cursor-wait opacity-60' : 'cursor-pointer hover:-translate-y-0.5'
          } ${dragging ? '-translate-y-1 outline-2 outline-action' : ''}`}
        >
          <p className="text-[1.25rem] font-[560] text-ink">
            {uploading ? 'Sending…' : dragging ? 'Let go to send it' : 'Drop a file here'}
          </p>
          {!uploading && <p className="link">or choose one</p>}
          <p className="label mt-2">PDF, PNG or JPG, up to 10 MB</p>
        </div>
      </Dragger>
    </div>
  );
}
