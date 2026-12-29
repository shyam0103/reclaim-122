import { test, expect } from '@playwright/test'

test.use({timezoneId: 'Asia/Kolkata', viewport: { width: 390, height: 844 }})

test('open application rolls into M2 at local midnight', async ({page}) => {
  await page.clock.install({time: new Date('2027-03-31T23:59:30+05:30')})
  await page.goto('/')
  await expect(page.getByText('Day 90 of 90')).toBeVisible()
  await page.clock.fastForward(31000)
  await expect(page.getByText('Day 1 of 91')).toBeVisible()
  await expect(page.getByText('M1 · 2027 complete')).toBeVisible()
  await page.getByRole('button',{name:'Dismiss'}).click()
  await expect(page.getByRole('button',{name:/M3/})).toBeDisabled()
})

test('yearly totals and historical edits stay in the selected period', async ({page}) => {
  await page.clock.setFixedTime(new Date('2028-04-04T12:00:00Z'))
  await page.goto('/#/analytics')
  await page.getByText('View yearly analytics').click()
  await expect(page.getByText('Completed / 366')).toBeVisible()
  await expect(page.getByText('2028 · Consistency by mission')).toBeVisible()
  await page.getByRole('link',{name:'Calendar', exact:true}).click()
  await page.getByLabel('Year',{exact:true}).selectOption('2026')
  await page.getByRole('button',{name:'2026-12-31'}).click()
  await expect(page.getByText(/Day 122 of 122/)).toBeVisible()
  await page.locator('textarea').fill('Archive test')
  await page.getByRole('button',{name:'Save day'}).click()
  await expect(page.getByText(/Saved/)).toBeVisible()
  await page.getByRole('link',{name:'Today',exact:true}).click()
  await expect(page.locator('textarea')).not.toHaveValue('Archive test')
  await page.getByRole('link',{name:'Calendar',exact:true}).click()
  await page.getByRole('button',{name:'2026-12-31'}).click()
  await expect(page.locator('textarea')).toHaveValue('Archive test')
})
