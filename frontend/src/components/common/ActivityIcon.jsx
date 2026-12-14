import { FiActivity, FiBriefcase, FiMessageSquare, FiSettings, FiTag, FiUsers } from 'react-icons/fi';

export function ActivityIcon({ type }) {
  const normalizedType = String(type || '').toLowerCase();
  const Icon = normalizedType.includes('ticket')
    ? FiTag
    : normalizedType.includes('message') || normalizedType.includes('conversation')
      ? FiMessageSquare
      : normalizedType.includes('company') || normalizedType.includes('tenant')
        ? FiBriefcase
        : normalizedType.includes('user') || normalizedType.includes('admin')
          ? FiUsers
          : normalizedType.includes('setting') || normalizedType.includes('support_access')
            ? FiSettings
            : FiActivity;

  return <Icon aria-hidden="true" />;
}
