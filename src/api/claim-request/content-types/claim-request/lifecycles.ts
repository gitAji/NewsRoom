import { emailLayout, escapeHtml, brand } from '../../../../utils/email-layout';

/**
 * Business directory "claim this listing" flow:
 *  1. Anyone can submit a claim for an existing listing (public create only - no read/update).
 *  2. The newsroom gets an e-mail with a link to review it in the admin; the claimant gets a
 *     confirmation. Nothing is auto-approved - an editor checks the claim and sets its status.
 *  3. Setting status to "approved" in the admin marks the linked listing as verified.
 * Mirrors api::contact-message's e-mail pattern.
 */
export default {
  async afterCreate(event: any) {
    const claim: any = await strapi
      .documents('api::claim-request.claim-request' as any)
      .findOne({ documentId: event.result.documentId, populate: ['listing'] } as any);
    if (!claim) return;

    if (process.env.SMTP_USER) {
      const email = strapi.plugin('email').service('email');
      const notifyTo = process.env.CONTACT_NOTIFY_EMAIL || process.env.SMTP_USER;
      const adminUrl = `${(process.env.PUBLIC_URL || 'https://newsroom-94y7.onrender.com').replace(/\/$/, '')}/admin/content-manager/collection-types/api::claim-request.claim-request/${claim.documentId}`;
      const listingName = (claim as any).listing?.name || 'Unknown listing';

      try {
        await email.send({
          to: notifyTo,
          replyTo: `${claim.name} <${claim.email}>`,
          subject: `Business claim request: ${listingName}`,
          html: emailLayout({
            title: 'New business claim request',
            preheader: `${claim.name} wants to claim "${listingName}"`,
            body: `<table style="font-size:14px;margin-bottom:16px">
                <tr><td style="color:#6b6b70;padding-right:12px">Listing</td><td><strong>${escapeHtml(listingName)}</strong></td></tr>
                <tr><td style="color:#6b6b70;padding-right:12px">Name</td><td>${escapeHtml(claim.name)}</td></tr>
                <tr><td style="color:#6b6b70;padding-right:12px">E-mail</td><td><a href="mailto:${escapeHtml(claim.email)}">${escapeHtml(claim.email)}</a></td></tr>
                ${claim.phone ? `<tr><td style="color:#6b6b70;padding-right:12px">Phone</td><td>${escapeHtml(claim.phone)}</td></tr>` : ''}
              </table>
              ${claim.message ? `<div style="background:#f6ecf5;border-left:4px solid #61315D;padding:14px 16px;white-space:pre-wrap">${escapeHtml(claim.message)}</div>` : ''}
              <p style="color:#6b6b70;font-size:13px"><a href="${adminUrl}">Review this claim in Strapi</a></p>`,
          }),
        });

        await email.send({
          to: claim.email,
          subject: `${brand.name}: we received your claim request`,
          html: emailLayout({
            title: `Thank you, ${escapeHtml(claim.name)}!`,
            preheader: 'We have received your business claim request.',
            body: `<p>உங்கள் வணிக உரிமைகோரல் கிடைத்தது. எங்கள் குழு சரிபார்த்த பிறகு தொடர்பு கொள்வோம்.</p>
              <p>We received your request to claim "${escapeHtml(listingName)}" and will be in touch after our team reviews it.</p>`,
          }),
        });
      } catch (err) {
        strapi.log.error(`Claim request e-mail failed: ${(err as Error).message}`);
      }
    }

    await approveIfNeeded(claim);
  },

  async afterUpdate(event: any) {
    const claim: any = await strapi
      .documents('api::claim-request.claim-request' as any)
      .findOne({ documentId: event.result.documentId, populate: ['listing'] } as any);
    if (!claim) return;
    await approveIfNeeded(claim);
  },
};

async function approveIfNeeded(claim: any) {
  if (claim.status !== 'approved' || !claim.listing) return;
  const documentId = claim.listing.documentId;

  // update() only ever touches the draft version - if the listing is already
  // published, the live copy needs an explicit publish() too so the Verified
  // badge shows up on the site immediately instead of waiting on an editor.
  const published: any = await strapi
    .documents('api::listing.listing' as any)
    .findOne({ documentId, status: 'published' } as any);

  if (published ? published.isVerified : claim.listing.isVerified) return;

  await strapi.documents('api::listing.listing' as any).update({
    documentId,
    data: { isVerified: true } as any,
  });
  if (published) {
    await strapi.documents('api::listing.listing' as any).publish({ documentId } as any);
  }
}
