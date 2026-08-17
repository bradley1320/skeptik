import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Layout from './Layout'

vi.mock('./Navbar', () => ({ default: () => <nav>navbar</nav> }))
vi.mock('./VerificationBanner', () => ({ default: () => null }))

function renderLayout() {
  return render(
    <MemoryRouter>
      <Layout><p>page content</p></Layout>
    </MemoryRouter>
  )
}

describe('Layout', () => {
  it('renders the page it wraps', () => {
    renderLayout()
    expect(screen.getByText('page content')).toBeInTheDocument()
  })

  // These used to live only inside Landing.jsx, so a user who landed directly on /signup could
  // register without the policies being reachable anywhere on the page.
  it('exposes legal links and a contact address on every route', () => {
    renderLayout()
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
    expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute(
      'href',
      'mailto:support@skeptik.app'
    )
  })
})
