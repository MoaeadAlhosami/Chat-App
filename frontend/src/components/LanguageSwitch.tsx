import { Select } from 'antd';
import i18n from '../i18n';
import { useTranslation } from 'react-i18next';

const options = [
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'العربية' }
];

export default function LanguageSwitch() {
  const { i18n: i18 } = useTranslation();
  return (
    <Select
      value={i18.language.startsWith('ar') ? 'ar' : 'en'}
      onChange={(v) => i18n.changeLanguage(v)}
      options={options}
      style={{ width: 140 }}
      size="middle"
    />
  );
}
