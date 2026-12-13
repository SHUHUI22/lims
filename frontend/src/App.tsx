import AppRoutes from './routes/AppRoutes';
import DevPersonaSwitcher from './components/DevPersonaSwitcher';
import ErrorBoundary from './components/ErrorBoundary';
import useUatMode from './hooks/useUatMode';

function App() {
   const uatMode = useUatMode();
   // hide locally with VITE_HIDE_DEV_PERSONA=true in frontend/.env.local
   const showDevSwitcher = import.meta.env.DEV && import.meta.env.VITE_HIDE_DEV_PERSONA !== 'true';

   return (
      <ErrorBoundary fullScreen>
         <AppRoutes />
         {/* in UAT mode (deployed server) stakeholders use the same switcher to log in as a persona */}
         {(showDevSwitcher || uatMode) && <DevPersonaSwitcher uatMode={uatMode} />}
      </ErrorBoundary>
   );
}

export default App;
