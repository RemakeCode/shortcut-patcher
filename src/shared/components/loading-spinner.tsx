import { Spinner } from '@decky/ui';

//language=css
const spinnerStyles = `
  .gsp-spinner-wrapper {
    display: flex;
    height: 70vh;
    width: 100vw;
    align-items: center;
    justify-content: center;
  }
`;

const LoadingSpinner = () => (
  <>
    <style>{spinnerStyles}</style>
    <div className='gsp-spinner-wrapper'>
      <Spinner width='24px' height='24px' />
    </div>
  </>
);

export default LoadingSpinner;
