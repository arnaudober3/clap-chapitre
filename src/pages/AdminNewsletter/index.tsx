import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Breves from './Breves';
import MailPreview, { Picture, Stage, type Month } from './MailPreview';
import SendPanel from './SendPanel';
import {
  useAdminBilan,
  useAdminBilans,
  useAdminNewsletter,
  type AdminBilanItem,
  type NewsletterData,
  type NewsletterSendRecord,
} from '../../api/admin';
import { onContentChanged } from '../../api/adminEvents';
import { useAdminShell } from '../../components/layout/adminShell';
import { FailedNote, Loading, Menu, Skeleton } from '../../components/ui';
import { ofMonthId, subscribersLabel } from '../../format';
import { editionFor, instantDay, monthDesign } from '../../newsletter';
import { SECTION_LABEL } from '../../sections';
import site from '../../components/ui/site.module.css';
import admin from '../../components/ui/admin.module.css';
import styles from './AdminNewsletter.module.css';

/** The e-mails remembered at the bottom of the column. */
const SENDS_SHOWN = 5;

export default function AdminNewsletterPage() {
  const bilans = useAdminBilans();
  const newsletter = useAdminNewsletter();
  const [params, setParams] = useSearchParams();
  const { leave } = useAdminShell();

  const months = (bilans.data?.items ?? []).filter((item) => item.status === 'published');
  const month = months.find((item) => item.id === params.get('mois')) ?? months[0];
  const failed = bilans.status === 'error' || newsletter.status === 'error';

  return (
    <div className={site.enter} data-testid="admin-newsletter-page">
      <div className={admin.phead}>
        <h1 className={`${site.h1} ${site.mid}`}>Courrier du mois</h1>
        {!failed && month && (
          <div className={styles.choice}>
            <Menu
              label="Mois"
              options={months.map((item) => ({
                id: item.id,
                label: `${item.monthLabel} ${item.year}`,
              }))}
              value={month.id}
              onChange={(mois) => {
                if (mois !== month.id) leave(() => setParams({ mois }, { replace: true }));
              }}
              end
            />
          </div>
        )}
      </div>

      {failed ? (
        <FailedNote
          text="Le courrier n’a pas pu se charger."
          onRetry={() => {
            bilans.reload();
            newsletter.reload();
          }}
        />
      ) : !bilans.data || !newsletter.data ? (
        <MailSkeleton />
      ) : month ? (
        <Edition
          key={month.id}
          month={month}
          newsletter={newsletter.data}
          onChanged={newsletter.reload}
        />
      ) : (
        <div className={site.note}>
          <p className={site.lead}>Le courrier se compose à partir d’un mois publié.</p>
          <Link to="/admin/coups-de-coeur" className={site.btn}>
            Voir les coups de cœur
          </Link>
        </div>
      )}
    </div>
  );
}

function Edition({
  month,
  newsletter,
  onChanged,
}: {
  month: AdminBilanItem;
  newsletter: NewsletterData;
  onChanged: () => void;
}) {
  const { data, status, reload } = useAdminBilan(month.id);
  const booked = newsletter.scheduled.find((entry) => entry.bilanId === month.id);
  const record = newsletter.sends.find(
    (entry) => entry.kind === 'bilan' && entry.bilanId === month.id,
  );
  // Older than the sends the server lists: the month itself still knows the day.
  const sentAt =
    record?.sentAt ?? (month.mail && 'sentAt' in month.mail ? month.mail.sentAt : undefined);

  const [typed, setTyped] = useState<string>();
  /** The brève whose card is open. */
  const [editing, setEditing] = useState<string>();

  useEffect(() => onContentChanged(reload), [reload]);
  const subject = record?.subject ?? typed ?? booked?.subject ?? month.title;

  if (status === 'error') {
    return <FailedNote text="Le courrier n’a pas pu se charger." onRetry={reload} />;
  }
  if (!data) return <MailSkeleton month={month} />;

  return (
    <div className={`${admin.ed} ${styles.post}`}>
      <MailPreview month={month} edition={editionFor(data.bilan)} subject={subject}>
        <Breves
          bilanId={month.id}
          month={month}
          stored={data.breves}
          readOnly={sentAt !== undefined}
          editing={editing}
          onEditing={setEditing}
        />
      </MailPreview>
      <aside className={admin.side}>
        {sentAt ? (
          <section>
            <h2>Envoyé</h2>
            <p>
              Le {instantDay(sentAt)}
              {record && `, à ${subscribersLabel(record.recipientCount)}`}.
            </p>
          </section>
        ) : (
          <SendPanel
            bilanId={month.id}
            subject={subject}
            onSubject={setTyped}
            stats={newsletter.stats}
            booked={booked}
            writing={editing !== undefined}
            onChanged={onChanged}
          />
        )}
        {newsletter.sends.length > 0 && (
          <section>
            <h2>Derniers envois</h2>
            {newsletter.sends.slice(0, SENDS_SHOWN).map((entry) => (
              <p key={entry.id} data-testid="newsletter-send">
                <span className={admin.sentTitle}>{sendTitle(entry)}</span>
                <span className={site.small}>
                  {instantDay(entry.sentAt)}
                  {entry.failureCount > 0 && (
                    <span className={site.err}>, {entry.failureCount} non remis</span>
                  )}
                </span>
              </p>
            ))}
          </section>
        )}
      </aside>
    </div>
  );
}

/** "Courrier de juillet", or "Critique, Un dernier été" for a section's own e-mail. */
function sendTitle(entry: NewsletterSendRecord): string {
  if (entry.kind === 'bilan') return `Courrier ${ofMonthId(entry.bilanId)}`;
  return `${SECTION_LABEL[entry.section ?? 'critique']}, ${entry.title}`;
}

/** The month is known before its content: its picture and colours are already right. */
function MailSkeleton({ month }: { month?: Month }) {
  const sheet = (
    <div className={styles.mail}>
      <div className={styles.sheet}>
        {month ? (
          <Picture file={monthDesign(month.year, month.month).paysage} height={154} />
        ) : (
          <Skeleton height={154} style={{ borderRadius: '12px 12px 0 0' }} />
        )}
        <div className={styles.letter}>
          <Skeleton width="150px" height={18} />
          <Skeleton width="70%" height={30} />
          <Skeleton width="90%" height={20} />
          <Skeleton height={108} style={{ marginTop: 24 }} />
          <Skeleton height={108} style={{ marginTop: 24 }} />
        </div>
      </div>
      <div className={styles.sheet}>
        <div className={styles.letter}>
          <Skeleton width="130px" height={38} />
          <Skeleton height={108} style={{ marginTop: 24 }} />
        </div>
      </div>
    </div>
  );
  return (
    <Loading className={`${admin.ed} ${styles.post}`}>
      {month ? <Stage month={month}>{sheet}</Stage> : <div className={styles.stage}>{sheet}</div>}
      <div className={admin.side}>
        <Skeleton height={48} />
        <Skeleton height={44} style={{ borderRadius: 999 }} />
        <Skeleton height={44} style={{ borderRadius: 999 }} />
      </div>
    </Loading>
  );
}
