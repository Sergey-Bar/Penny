import CalculatorPage from "../[slug]/page";

/** Static route kept so existing links work; the view lives in /calculators/[slug]. */
export default function Page() {
  return CalculatorPage({
    params: Promise.resolve({ slug: "clearing-house" }),
  } as PageProps<"/calculators/[slug]">);
}
