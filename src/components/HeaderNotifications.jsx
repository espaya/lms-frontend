import { Link } from "react-router-dom";
import { PATHS } from "../router";

export default function HeaderNotifications() {
  return (
    <>
      <div className="nav-item dropdown notification dropdown">
        <div data-bs-toggle="dropdown">
          <div className="notify-bell icon-menu">
            <span>
              <i className="ri-notification-2-line" />
            </span>
          </div>
        </div>
        <div
          tabIndex={-1}
          role="menu"
          aria-hidden="true"
          className="dropdown-menu notification-list dropdown-menu dropdown-menu-right"
        >
          <div className="lists">
            <a className="d-block pt-10 pb-10 border-bottom" href="#">
              <div className="d-flex align-items-center">
                <span className="me-16 icon  bg-success-lighten text-success">
                  <i className="ri-check-line" />
                </span>
                <div>
                  <h6 className="mb-0 fs-14">Device confirmation completed</h6>
                  <span className="fs-13 text-muted">
                    020-11-04
                    {/* */}
                    {/* */}12:00:23
                  </span>
                </div>
              </div>
            </a>
            <a className="d-block pt-10 pb-10 border-bottom" href="#">
              <div className="d-flex align-items-center">
                <span className="me-16 icon  bg-danger-lighten text-danger">
                  <i className="ri-close-line" />
                </span>
                <div>
                  <h6 className="mb-0 fs-14">2FA verification failed</h6>
                  <span className="fs-13 text-muted">
                    020-11-04
                    {/* */}
                    {/* */}12:00:23
                  </span>
                </div>
              </div>
            </a>
            <a className="d-block pt-10 pb-10 border-bottom" href="#">
              <div className="d-flex align-items-center">
                <span className="me-16 icon  bg-warning-lighten text-warning">
                  <i className="ri-question-mark" />
                </span>
                <div>
                  <h6 className="mb-0 fs-14">Phone verification pending</h6>
                  <span className="fs-13 text-muted">
                    020-11-04
                    {/* */}
                    {/* */}12:00:23
                  </span>
                </div>
              </div>
            </a>
            <a className="d-block pt-10 pb-10 border-bottom" href="#">
              <div className="d-flex align-items-center">
                <span className="me-16 icon  bg-warning-lighten text-warning">
                  <i className="ri-question-mark" />
                </span>
                <div>
                  <h6 className="mb-0 fs-14">Phone verification pending</h6>
                  <span className="fs-13 text-muted">
                    020-11-04
                    {/* */}
                    {/* */}12:00:23
                  </span>
                </div>
              </div>
            </a>
            <Link to={PATHS.NOTIFICATIONS}>
              See more
              <i className="ri-arrow-right-s-line" />
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
