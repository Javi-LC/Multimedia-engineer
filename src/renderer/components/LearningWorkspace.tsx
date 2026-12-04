import { Activity, lazy, Suspense } from 'react';
import { AudioLines, Film, Grid3X3, Palette, SlidersHorizontal } from 'lucide-react';
import type { JpegExample } from '../../shared/jpeg-blocks';
import { QuantizationLab } from './QuantizationLab';
import { ChromaLab } from './ChromaLab';
import { JpegBlockLab } from './JpegBlockLab';
import '../learning.css';

const AudioLab = lazy(() => import('./AudioLab').then(({ AudioLab }) => ({ default: AudioLab })));
const VideoMotionLab = lazy(() =>
  import('./VideoMotionLab').then(({ VideoMotionLab }) => ({ default: VideoMotionLab })),
);

export type LearningLesson = 'quantization' | 'chroma' | 'jpeg-blocks' | 'audio' | 'video';

export function LearningWorkspace({
  lesson,
  onLesson,
  onExperiment,
  experimentBusy,
}: {
  lesson: LearningLesson;
  onLesson: (lesson: LearningLesson) => void;
  onExperiment: (example: JpegExample) => void;
  experimentBusy: boolean;
}) {
  return (
    <div className="learning-workspace">
      <nav className="learning-lessons" aria-label="Prácticas de Aprender">
        <button
          aria-pressed={lesson === 'quantization'}
          className={lesson === 'quantization' ? 'selected' : ''}
          onClick={() => onLesson('quantization')}
        >
          <SlidersHorizontal size={13} /> Cuantización
        </button>
        <button
          aria-pressed={lesson === 'chroma'}
          className={lesson === 'chroma' ? 'selected' : ''}
          onClick={() => onLesson('chroma')}
        >
          <Palette size={13} /> Crominancia
        </button>
        <button
          aria-pressed={lesson === 'jpeg-blocks'}
          className={lesson === 'jpeg-blocks' ? 'selected' : ''}
          onClick={() => onLesson('jpeg-blocks')}
        >
          <Grid3X3 size={13} /> JPEG por bloques
        </button>
        <button
          aria-pressed={lesson === 'audio'}
          className={lesson === 'audio' ? 'selected' : ''}
          onClick={() => onLesson('audio')}
        >
          <AudioLines size={13} /> Audio
        </button>
        <button
          aria-pressed={lesson === 'video'}
          className={lesson === 'video' ? 'selected' : ''}
          onClick={() => onLesson('video')}
        >
          <Film size={13} /> Vídeo
        </button>
      </nav>
      <div className="learning-instrument" hidden={lesson !== 'quantization'}>
        <QuantizationLab />
      </div>
      <div className="learning-instrument" hidden={lesson !== 'chroma'}>
        <ChromaLab />
      </div>
      <div className="learning-instrument" hidden={lesson !== 'jpeg-blocks'}>
        <JpegBlockLab onExperiment={onExperiment} experimentBusy={experimentBusy} />
      </div>
      <Activity mode={lesson === 'audio' ? 'visible' : 'hidden'}>
        <div className="learning-instrument">
          <Suspense fallback={<p role="status">Preparando el laboratorio de audio…</p>}>
            <AudioLab active={lesson === 'audio'} />
          </Suspense>
        </div>
      </Activity>
      <Activity mode={lesson === 'video' ? 'visible' : 'hidden'}>
        <div className="learning-instrument">
          <Suspense fallback={<p role="status">Preparando el laboratorio de vídeo…</p>}>
            <VideoMotionLab />
          </Suspense>
        </div>
      </Activity>
    </div>
  );
}
