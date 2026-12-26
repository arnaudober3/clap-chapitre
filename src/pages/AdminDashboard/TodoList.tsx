import { Link } from 'react-router-dom';
import { SiteIcon } from '../../components/ui';
import { frNumber, monthName, ofMonthId, sinceLabel, subscribersLabel } from '../../format';
import { instantDay } from '../../newsletter';
import { SECTION_LABEL, sectionAgrees } from '../../sections';
import type { DashboardData } from '../../api/admin';
import type { IconName } from '../../components/ui/SiteIcon';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminDashboard.module.css';

interface Task {
  key: string;
  icon: IconName;
  title: string;
  sub: string;
  action: string;
  to: string;
  state?: unknown;
}

/** What waits for the editor, the most pressing first. */
function tasksOf(todo: DashboardData['todo']): Task[] {
  const { missed, comments, mail, months, sections } = todo;
  return [
    ...missed.map((id) => ({
      key: `missed-${id}`,
      icon: 'warning' as const,
      title: `Le courrier ${ofMonthId(id)} n’est pas parti`,
      sub: 'L’heure prévue est passée',
      action: 'Voir le mois',
      to: `/admin/coups-de-coeur/${id}`,
    })),
    ...(comments.count > 0
      ? [
          {
            key: 'comments',
            icon: 'message' as const,
            title: `${frNumber(comments.count)} commentaire${comments.count > 1 ? 's' : ''} à relire`,
            sub: comments.oldest
              ? `${comments.count > 1 ? 'Le plus ancien attend' : 'Il attend'} depuis le ${instantDay(comments.oldest)}`
              : '',
            action: 'Relire',
            to: '/admin/commentaires',
          },
        ]
      : []),
    ...(mail
      ? [
          {
            key: 'mail',
            icon: 'mail' as const,
            title: `Courrier ${ofMonthId(mail.bilanId)}`,
            sub: `Prêt pour ${subscribersLabel(mail.subscribers)}`,
            action: 'Préparer',
            to: `/admin/courrier-du-mois?mois=${mail.bilanId}`,
          },
        ]
      : []),
    ...months.map(({ id, updatedAt }) => ({
      key: `month-${id}`,
      icon: 'pen' as const,
      title: `${monthName(Number(id.slice(5, 7)))} ${id.slice(0, 4)}`,
      sub: `Coups de cœur en brouillon · modifiés ${sinceLabel(updatedAt)}`,
      action: 'Reprendre',
      to: `/admin/coups-de-coeur/${id}`,
    })),
    ...sections.map(({ id, title, section, updatedAt }) => ({
      key: `${id}-${section}`,
      icon: 'pen' as const,
      title,
      sub: `${SECTION_LABEL[section]} en brouillon · ${sectionAgrees(section, 'modifié')} ${sinceLabel(updatedAt)}`,
      action: 'Reprendre',
      to: `/admin/articles/${id}`,
      state: { section },
    })),
  ];
}

export default function TodoList({ todo }: { todo: DashboardData['todo'] }) {
  const tasks = tasksOf(todo);
  if (tasks.length === 0) {
    return <p className={site.lead}>Rien n’attend. Tout ce qui est écrit est en ligne.</p>;
  }
  return (
    <div className={admin.lines} data-testid="todo-list">
      {tasks.map((task) => (
        <Link key={task.key} to={task.to} state={task.state} className={styles.todo}>
          <SiteIcon
            name={task.icon}
            size={22}
            className={task.icon === 'warning' ? styles.lost : undefined}
          />
          <span>
            <span className={`${admin.ttl} ${styles.what}`}>{task.title}</span>
            <span className={site.small}>{task.sub}</span>
          </span>
          <span className={styles.go}>
            <span>{task.action}</span>
            <SiteIcon name="right" size={20} />
          </span>
        </Link>
      ))}
    </div>
  );
}
