import logo from '../assets/brand/logo/routewell-logo.svg'
import reversed from '../assets/brand/logo/routewell-logo-reversed.svg'
import icon from '../assets/brand/icon/routewell-icon.svg'

export function BrandLogo({ decorative = false, workspace = false }: { decorative?: boolean; workspace?: boolean }) {
  return (
    <span className={`routewell-logo${workspace ? ' routewell-logo-workspace' : ''}`}>
      <img className="routewell-logo-light" src={logo} width="176" height="40" alt={decorative ? '' : 'Routewell'} draggable={false} />
      {workspace && <>
        <img className="routewell-logo-dark" src={reversed} width="176" height="40" alt={decorative ? '' : 'Routewell'} draggable={false} />
        <img className="routewell-logo-icon" src={icon} width="32" height="32" alt={decorative ? '' : 'Routewell'} draggable={false} />
      </>}
    </span>
  )
}
