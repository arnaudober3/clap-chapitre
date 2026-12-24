import { NewsletterBlock } from '../../components/ui';

/**
 * Home's newsletter band: the shared Salon dark card in its centred 'band'
 * layout. The copy names the two e-mails a subscriber gets — the monthly bilan
 * and the announced avis. Not every avis is announced (the editor chooses), so
 * it must not promise each one.
 */
export default function Newsletter() {
  return (
    <NewsletterBlock
      variant="band"
      title="Votre prochain coup de cœur, par e-mail"
      copy="Les coups de cœur chaque mois et, entre deux, de nouveaux avis."
      placeholder="votre@email.fr"
      cta="S’abonner"
    />
  );
}
