import { Button } from 'antd';
import { useTheme } from '../features/theme/ThemeProvider';
import { useTranslation } from 'react-i18next';

export default function ThemeToggle() {
  const { mode, toggle } = useTheme();
  const { t } = useTranslation('common');
  return (
    <Button onClick={toggle} type="default">
      {t('theme.toggle')} ({mode})
    </Button>
  );
}
