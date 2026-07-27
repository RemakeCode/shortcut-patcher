import { Spinner } from '@decky/ui';
import type { FC } from 'react';

//language=css
const spinnerStyles = `
  .gsp-spinner-wrapper {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: center;
  }

  .gsp-spinner-wrapper--fill {
    height: 70vh;
    width: 100vw;
  }
`;

interface LoadingSpinnerProps {
  fill?: boolean;
}

const LoadingSpinner: FC<LoadingSpinnerProps> = ({ fill = false }) => (
  <>
    <style>{spinnerStyles}</style>
    <div className={`gsp-spinner-wrapper${fill ? ' gsp-spinner-wrapper--fill' : ''}`}>
      <Spinner width='24px' height='24px' />
    </div>
  </>
);

export default LoadingSpinner;
