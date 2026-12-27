import { redirect } from 'next/navigation';

/** Your twin became Access in v2. Old links land there. */
export default function Page() {
  redirect('/access');
}
