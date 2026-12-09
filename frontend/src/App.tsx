import AppRoutes from './routes/AppRoutes';
import DevPersonaSwitcher from './components/DevPersonaSwitcher';
import ErrorBoundary from './components/ErrorBoundary';

function App() {
   return (
      <ErrorBoundary fullScreen>
         <AppRoutes />
         {/* hide locally with VITE_HIDE_DEV_PERSONA=true in frontend/.env.local */}
         {import.meta.env.DEV && import.meta.env.VITE_HIDE_DEV_PERSONA !== 'true' && <DevPersonaSwitcher />}
      </ErrorBoundary>
   );
}

export default App;
