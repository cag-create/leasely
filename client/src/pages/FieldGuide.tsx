import { useState } from "react";
import { ArrowUpRight, ChevronDown, Search } from "lucide-react";
import Navbar from "@/components/Navbar";
type Lesson = [string, string, ...string[]];
const free: Lesson[] = [
  [
    "Create your free account",
    "/signup?next=/list-property",
    "Register with an email you can check. Open the verification email and follow its link.",
    "Sign in and open List free. Choose a rental, a purchase offer or a rental CSV import. You can publish unlimited listings without a subscription or card.",
    "Only publish homes you own or have permission to market. Keep each listing current and remove it when it becomes unavailable.",
  ],
  [
    "Build a rental listing",
    "/list-property",
    "Give the listing a descriptive title. Pick the property type and indicate pet and shared living options.",
    "Enter the street, city, state and ZIP. Select Verify address on map and check the pin. Correct the address or enter manual coordinates if needed.",
    "Enter rent, deposit, bedrooms, bathrooms and size. Check the dollar amounts and add features.",
    "Upload photos you have permission to use. Write a description, include availability and enter a contact method you want displayed publicly.",
  ],
  [
    "Use the microphone",
    "/list-property",
    "Choose Fill by voice and allow microphone access. Select Multiple fields or choose a single field for longer answers.",
    "Say “Title Sunny cottage, property type house, city Memphis, rent sixteen hundred, deposit two thousand, bedrooms three.” Select Stop listening.",
    "Check the transcript and every proposed replacement. Fix any errors, then select Apply to draft. Review each step before publishing.",
    "If the microphone is unavailable, use keyboard dictation in the transcript box. Your browser may process speech remotely. Keep passwords and payment information out of dictation.",
  ],
  [
    "Publish and share",
    "/list-property",
    "On the last step, choose List on the marketplace. Private records stay out of public search.",
    "Check your contact details and map location. Choose Publish Listing, then open the public page and copy its address.",
    "Open that address in a signed-out window and confirm the listing, photos and rent are correct.",
  ],
  [
    "Edit or take a listing down",
    "/my-listings",
    "Find your property using the search and status controls. Select Edit listing, change details and save.",
    "View the public page to verify your changes. Choose Deactivate listing and confirm when you want it removed from search.",
    "Repeat for each rental you want to update. You can add another home without removing an existing one.",
  ],
  [
    "Import rental listings for free",
    "/import-listings",
    "Choose an import source. Use the Keycove CSV template or enter rentals manually. Import up to 200 rentals per batch and repeat as needed.",
    "Review addresses, rent and contact information. Fix errors in the source and upload it again. Confirm permission and choose Publish to make the valid rentals public.",
    "Use the separate Pro portfolio import for private tenant, lease and HOA records. Never include private records in a public listing.",
  ],
  [
    "List a home for sale or creative financing",
    "/buyers",
    "Choose New purchase listing. Enter the property, financing structure and proposed terms. Review the amounts and save.",
    "Share a link directly or choose Public marketplace to appear in search. Choose Paused to disable the listing and its link.",
    "Open the listing to review submissions and contact interested buyers. Pro adds automated invitations, AI summaries and contract workflows.",
  ],
  [
    "Browse, map and save homes",
    "/marketplace",
    "Use Browse to search by location, rent and home features. Switch to Map to explore pins.",
    "Open a listing to review details and contact the lister. Sign in to save a home using the heart. Revisit it under Saved.",
  ],
  [
    "Explore purchase options",
    "/marketplace/buy",
    "Review the purchase structure and proposed terms. A link-only home requires the seller’s invitation.",
    "Enter contact details, down payment, monthly budget and monthly income. Add a proposal if needed.",
    "Read any acknowledgment before agreeing. Acknowledging proposed terms is separate from signing a contract.",
  ],
  [
    "Apply, check status and message an owner",
    "/my-applications",
    "Follow the application link. Review costs, timing and disclosures. Complete the required fields and submit only after checking your information.",
    "Create a free account using the exact application email. Verify it, then open My applications.",
    "Select Message seller or Message landlord. Type or dictate a draft and press Send message. Check the same conversation for replies.",
  ],
  [
    "Tenant login, rent and maintenance",
    "/tenant/login",
    "Use the email invited by your manager. Follow the sign-in instructions and review your property and lease details.",
    "In Payments, review the amount and period. Follow the checkout instructions. Check payment status before retrying a pending payment.",
    "In Maintenance, enter a title, category, priority and description. Add photos if appropriate, review and submit. For immediate danger use local emergency services.",
  ],
  [
    "Recover your login and get support",
    "/forgot-password",
    "Enter the email used for your listing. Check that inbox and spam folder for the reset link. Use the most recent link to set a new password.",
    "Sign back in and check My listings. If the property is missing, check which account you used before creating another listing. Contact support with the listing address and any error message.",
  ],
  [
    "Choose the right access",
    "/pro",
    "Free accounts support browsing, applications, unlimited rental and purchase listings and rental CSV imports.",
    "Pro adds portfolio migration, management, AI application summaries, lease workflows and branded websites. Public subscription checkout is paused. Existing members can sign in and others may request access.",
  ],
];
const pro: Lesson[] = [
  [
    "Start in the Pro Portal",
    "/pro",
    "Sign in with your manager account. Use the quick links for tenants, leases, work orders and HOA sites.",
    "Use List property for each rental. Follow the free guide for photos, map checks and publishing. Pro has no extra fee per listing.",
    "When Pro ends, your branded site and URL go offline. All active rentals and public purchase offers stay public. Private, link-only and paused listings keep their visibility.",
    "Use the Dashboard for portfolio navigation. If your account shows Free, check the email you signed in with before requesting access.",
  ],
  [
    "Publish a branded property website",
    "/pro",
    "Enter a public business name and a unique site name using lowercase letters, digits or hyphens. Avoid reserved names.",
    "Check your account contact email and public listings. Choose Publish my site and open Visit site. Copy the displayed address for sharing.",
    "Active rentals and public purchase offers appear automatically. Link-only listings and private property records are excluded. Manage your logo and brand color in Dashboard.",
  ],
  [
    "Compare local rent before pricing a listing",
    "/dashboard",
    "Find the rent rate search on the dashboard. Enter the property’s city and state and run the search.",
    "Compare the median with similar available homes. Check unit size, condition and included utilities before setting rent in My Listings.",
  ],
  [
    "Import a portfolio",
    "/move-to-keycove",
    "For a few properties, paste one address per line, including the unit, city, state and ZIP. Choose a property type, then select Review addresses. Keycove combines exact repeats.",
    "For a larger portfolio, copy spreadsheet rows with headers or upload a CSV or Excel file. Keep private spreadsheets private. Use one row per unit, including vacant units.",
    "Match columns and inspect the preview. Check addresses, units, tenant email addresses and rent amounts before confirming.",
    "Check every row marked for correction. Online rent setup starts off. Turn it on only if you want active rent records created for eligible tenants.",
    "Confirm the import count and compare the results with your source. Publish listings and send invitations separately.",
  ],
  [
    "Add a property and tenant by voice",
    "/crm",
    "Select Add in Properties. Enter the property address, type and units. Save and select that property.",
    "Open Tenants and choose Add Tenant. Tap Fill by voice and say “First name Jordan, last name Reed, email jordan at example dot com, move in date March 1 2027, rent sixteen hundred, deposit two thousand.”",
    "Stop listening. Check names, the email spelling, date and amounts. Apply to draft, confirm the property and press Add Tenant once.",
    "To log an existing lease, open the property’s Leases tab, select Add Lease, choose the tenant and fill the dates and amounts. Use the lease wizard for a document to sign.",
  ],
  [
    "Manage apartment complexes",
    "/complexes",
    "Create or select a complex. Enter the building details and unit or floor plan information.",
    "Review rent, availability and photos for each unit type. Keep availability current when occupancy changes.",
  ],
  [
    "Invite and review rental applicants",
    "/applications",
    "Select Send Application, choose the listing and review rent, deposit, screening fees and holding terms. Select the appropriate form.",
    "Copy the link or enter the intended email and send the invitation. In Received Applications, expand the applicant.",
    "Review the submitted details and automated checks. Ask about discrepancies using Message applicant before deciding. AI summaries do not verify identity or run background or credit reports.",
    "Record your own decision. After approval, review any generated lease draft before sending.",
  ],
  [
    "List a wrap or other creative financing opportunity",
    "/buyers",
    "Choose New purchase listing. Enter the address, purchase structure and proposed terms. Use Fill by voice for the draft.",
    "Review the price, down payment, rate, term, monthly amount and costs. Choose public, link only or paused visibility.",
    "Copy the buyer link or email the application. Open the submitted record, review the terms acknowledgment and compare the proposed budget with the stated payment.",
    "Message the applicant to clarify details. Approve manually when ready. Approval does not sign the contract.",
  ],
  [
    "Exchange private messages",
    "/buyers",
    "Open the buyer or rental application and select Message applicant. The conversation is specific to that application.",
    "Dictate or type a question. Review the draft and click Send message. Email notifications direct recipients to the free portal.",
    "Ask the applicant to verify the email used on the application. Keep sensitive documents and access codes out of chat.",
  ],
  [
    "Prepare and send a lease by voice",
    "/leases/send/wizard",
    "Select the property state and lease type, then continue to the fields. Confirm the legal parties before proceeding.",
    "Say “Tenant name Jordan Reed, tenant email jordan at example dot com, start date March 1 2027, end date February 29 2028, monthly rent sixteen hundred, security deposit two thousand.”",
    "Apply the preview and review address, dates, due day, late fee, utilities, occupants, pets, parking, termination provisions and any custom clauses.",
    "Review the complete document and recipient. Use the send control when ready. Check signature progress in Leases.",
  ],
  [
    "Use your own lease",
    "/leases/send/upload",
    "Upload the correct lease file. Use voice or type the parties, property, dates and amounts.",
    "Compare the fields with the actual document. Voice entry fills the surrounding form and leaves the uploaded file unchanged.",
    "Check the recipient and preview before sending. Keep signed copies in the appropriate record.",
  ],
  [
    "Send purchase contracts and review schedules",
    "/agreements",
    "Approve the buyer first. Choose the correct agreement type, property and recipient. Upload the final document.",
    "Review the selected file and email before sending. Buyers follow their private document link and verification steps to sign.",
    "Check signature status. If attaching an amortization schedule, verify principal, rate, term and rounding against the contract. A schedule does not collect money. Wrap note payments are not enabled.",
  ],
  [
    "Confirm move-in and key instructions",
    "/leases",
    "Open the lease and check both signatures. Confirm the required rent and deposit amounts.",
    "Check verified payment status. A pending bank debit or screenshot alone is insufficient to release access.",
    "Review the move-in instructions and approve release only when the requirements are met. Confirm the recipient and delivery status.",
  ],
  [
    "Check payment setup and reconcile rent",
    "/payouts",
    "Review the account name and payment readiness before sharing a rent link. Payment availability depends on the portfolio. New manager payment onboarding is paused.",
    "Use the tenant’s rent link for genuine rent. Check the property, period, outstanding balance and any existing automatic payments to avoid duplicates.",
    "Compare successful payments in Keycove with the merchant’s Stripe dashboard and bank payout. A sandbox payment cannot verify a real deposit.",
  ],
  [
    "Create a work order by voice",
    "/work-orders",
    "Choose New Work Order. Say “Title Kitchen leak, category plumbing, priority high, property address 100 Main Street, description Water under the sink.”",
    "Stop, review and apply. Check the property, urgency, tenant contact and assigned vendor. Creation can send notifications.",
    "Create the work order when ready. Review responses and update the status through completion. Use bulk dispatch only when you intend to notify all listed vendors.",
  ],
  [
    "Find contractors and agents",
    "/contractors",
    "Search the contractor directory for the trade and service area. Review relevant profiles and confirm qualifications directly.",
    "Choose a vendor in Work Orders to coordinate service. Use the Agents directory for real estate professionals.",
  ],
  [
    "Record income and expenses",
    "/accounting",
    "Choose Add Accounting Entry. Select income or expense and the correct category and property.",
    "Dictate or type the amount, date and description. Check the amount against your receipt before saving.",
    "Review the Income and Expenses tabs. Avoid adding a second manual entry for an expense already recorded by the HOA tracker.",
  ],
  [
    "Review contractor tax records",
    "/contractor-1099",
    "Select the relevant year and check contractor details and payment totals.",
    "Reconcile missing or duplicate entries against your records. Confirm filing requirements separately before relying on a tax report.",
  ],
  [
    "Track HOA dues your properties owe",
    "/hoa",
    "Choose Dues I owe and Add HOA. Select the correct property and enter the association, amount, frequency and due date. If you upload a statement, check the extracted fields.",
    "Set reminders and record special assessments separately. The autopay flag records an existing arrangement. It does not schedule a debit.",
    "Pay through the association’s own channel. After confirming payment, mark it paid to log the expense and move the due date forward.",
  ],
  [
    "Build an association site and collect member dues",
    "/hoa?view=sites",
    "Only association managers should use Collect dues. Select Create HOA site. Choose a permanent site name and enter the public association details.",
    "In the association’s own Stripe account, create a live Payment Link for the correct dues. Copy the buy.stripe.com link into the site editor. Never paste an API key.",
    "Use Check Stripe link to inspect the payee, amount and frequency without paying. Save a private draft or confirm authority and publish. Share the displayed site address.",
    "Verify actual receipts in that HOA’s Stripe dashboard. The link does not synchronize individual member balances. To remove access, edit the site and unpublish. Deactivate the payment link separately in Stripe if needed.",
  ],
  [
    "Manage follow-ups and notifications",
    "/actions",
    "Open Action center and review the current tasks. Choose a task to open its source record.",
    "Check alerts in the notification bell and resolve the underlying issue. Refresh the action list after changes.",
    "For missing emails check the address, spam folder and delivery status before resending. Contact support with a record number and no sensitive documents.",
  ],
  [
    "Manage service providers and vendor responses",
    "/work-orders",
    "Open a work order and check the assigned contractor or available vendors. Confirm the trade, service area and contact details.",
    "Review the job description before sharing it. Send a request only to the intended recipients and track their responses on the work order.",
    "Confirm the selected estimate and completion with the contractor. Enter the final expense in Accounting after checking the invoice.",
  ],
  [
    "Share listings and monitor activity",
    "/my-listings",
    "Choose a listing and review its public details. Confirm the correct price, availability and contact information before sharing.",
    "Share the public listing address. For private marketing, check visibility before using an invitation or a buyer link.",
    "Use Dashboard to review available activity and follow up on new inquiries. Deactivate unavailable inventory.",
  ],
  [
    "Invite a tenant and explain portal access",
    "/crm",
    "Choose the property and tenant. Check their email before sending a portal invitation or sharing the tenant login page.",
    "The tenant signs in with the invited address. Direct rental applicants to My applications until their tenant record is ready.",
    "Have the tenant check lease details, payments and maintenance. If the wrong unit is shown, stop and correct the tenant record before collecting money.",
  ],
  [
    "Troubleshoot voice and account access",
    "/support",
    "Use a supported browser on HTTPS and allow microphone access. When unavailable, use your keyboard microphone in the transcript box.",
    "Speak field names clearly and include the year for dates. If multiple values conflict, choose the individual field and try again. Apply only after reviewing the preview.",
    "For account problems verify the sign-in email and account type. Never send passwords, access codes or payment credentials to support.",
  ],
];
export default function FieldGuide() {
  const paid = window.location.pathname === "/pro-guide";
  const [text, setText] = useState("");
  const lessons = paid ? [...pro, ...free] : free;
  const results = lessons.filter(x =>
    x.join(" ").toLowerCase().includes(text.trim().toLowerCase())
  );
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <Navbar />
      <main className="max-w-4xl mx-auto p-4 sm:p-8 space-y-5">
        <header className="p-6 sm:p-10 rounded-3xl bg-[#102447] text-white">
          <p className="text-teal-200 tracking-widest uppercase text-xs font-bold">
            Keycove guides
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold mt-3 mb-4">
            {paid ? "Manage with Pro" : "List your property for free"}
          </h1>
          <p className="text-slate-200">
            {paid
              ? "From your first import to signed agreements, maintenance and HOA websites."
              : "Publish unlimited rentals and purchase offers for free. Learn how to browse, apply and message owners."}
          </p>
          <a
            className="mt-5 inline-flex gap-2 items-center rounded-xl bg-teal-200 text-slate-950 font-semibold px-4 py-3"
            href={paid ? "/pro" : "/list-property"}
          >
            {paid ? "Open Pro Portal" : "Start a free listing"}
            <ArrowUpRight size={18} />
          </a>
        </header>
        <nav className="flex gap-2 flex-wrap">
          {[
            ["/how-to-use", "List for free"],
            ["/pro-guide", "Pro features"],
          ].map(([url, label]) => (
            <a
              key={url}
              aria-current={location.pathname === url ? "page" : undefined}
              className={
                "rounded-xl px-5 py-3 font-semibold " +
                (location.pathname === url
                  ? "bg-indigo-700 text-white"
                  : "bg-white border")
              }
              href={url}
            >
              {label}
            </a>
          ))}
        </nav>
        <label className="flex gap-3 p-3 bg-white border rounded-xl items-center">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search guide"
            placeholder={
              paid
                ? "Search leases, repairs, HOA…"
                : "Search photos, map, messages…"
            }
            value={text}
            onChange={e => setText(e.target.value)}
            className="w-full min-w-0 text-base"
          />
        </label>
        <p aria-live="polite" className="text-sm text-slate-600">
          {results.length} topics ·{" "}
          {results.length
            ? "Select a topic to see each step."
            : "Try another search or switch guides."}
        </p>
        {results.map(([title, path, ...steps], i) => (
          <details
            className="rounded-2xl bg-white border p-5 group"
            key={title}
            open={i === 0}
          >
            <summary className="list-none flex gap-3 justify-between items-center cursor-pointer font-bold">
              <span>{title}</span>
              <ChevronDown
                className="shrink-0 group-open:rotate-180"
                size={18}
              />
            </summary>
            <ol className="my-5 list-decimal ml-5 space-y-3 text-slate-700">
              {steps.map(s => (
                <li key={s} className="pl-2">
                  {s}
                </li>
              ))}
            </ol>
            <a className="text-indigo-700 font-semibold underline" href={path}>
              Open tool
            </a>
          </details>
        ))}
        <a className="block underline py-4" href="/support">
          Contact Keycove support
        </a>
      </main>
    </div>
  );
}
