// Use the same path a visitor would use, including the overflow sheet.
export async function chooseTab(page, key) {
  const selector = key.startsWith('open:') ? 'data-studio' : 'data-a'
  const tab = page.locator('header nav ['+selector+'="'+key+'"]')
  await tab.waitFor({state:'attached'})
  if (await tab.isVisible()) return tab.click()
  await page.click('header nav [data-more-tabs]')
  await page.click('dialog [data-tab-choice="'+key+'"]')
  await page.waitForSelector('dialog', {state:'hidden'})
}

export const activeTab = (page, key) =>
  page.waitForSelector('header nav :is([data-a="'+key+'"],[data-current-tab="'+key+'"])[aria-current=page]:visible')
