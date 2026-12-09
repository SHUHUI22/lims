import LoadError from '../../../LoadError';
import type { ErrorText } from '../../../../utils/apiMessage';

type TabErrorProps = {
   message: string | ErrorText;
   onRetry?: () => void;
};

export default function TabError({ message, onRetry }: TabErrorProps) {
   return <LoadError message={message} onRetry={onRetry} />;
}
