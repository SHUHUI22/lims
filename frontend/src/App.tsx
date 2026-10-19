import AppRoutes from './routes/AppRoutes';
import DevPersonaSwitcher from './components/DevPersonaSwitcher';

function App() {
   return (
      <>
         <AppRoutes />
         {import.meta.env.DEV && <DevPersonaSwitcher />}
      </>
   );
}

export default App;

