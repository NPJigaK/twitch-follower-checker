import { useRef, useState } from "react";
import { createButton } from "react-social-login-buttons";
import { accessTokenKey, clientId, redirectUri, scope } from "@/lib/constants";
import { startAuthorization } from "@/lib/oauthTransaction";
import { Card, CardFooter, Typography } from "@material-tailwind/react";
import { navigateToUserLocalePage } from "@/lib/navigateToUserLocalePage";
import { Link } from "nextra-theme-docs";

function TwitchIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 64 64"
    >
      <path
        d="M5.7 0L1.4 10.985V55.88h15.284V64h8.597l8.12-8.12h12.418l16.716-16.716V0H5.7zm51.104 36.3L47.25 45.85H31.967l-8.12 8.12v-8.12H10.952V5.73h45.85V36.3zM47.25 16.716v16.716h-5.73V16.716h5.73zm-15.284 0v16.716h-5.73V16.716h5.73z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

const config = {
  text: "Authenticate with Twitch",
  icon: TwitchIcon,
  style: {
    background: "var(--twitch-sign-in-background)",
    border: "1px solid var(--twitch-sign-in-border)",
    margin: "50px auto",
    padding: "10px",
  },
  activeStyle: { background: "var(--twitch-sign-in-active-background)" },
};

const MyTwitchAuthenticateButton = createButton(config);

export default function AuthenticateWithTwitch() {
  const starting = useRef(false);
  const [failed, setFailed] = useState(false);
  const redirectToTwitch = async () => {
    if (starting.current) return;
    starting.current = true;
    try {
      await startAuthorization(
        clientId, redirectUri, scope, window.localStorage.getItem(accessTokenKey)
      );
    } catch {
      setFailed(true);
    } finally {
      starting.current = false;
    }
  };
  return (
    <div className="flex items-center justify-center mb-4 mt-4">
      <Card className="w-96 dark:bg-gray-900">
        <CardFooter className="pt-0">
          <MyTwitchAuthenticateButton
            className="twitch-sign-in"
            onClick={redirectToTwitch}
          />
          {failed && (
            <p role="alert" className="text-sm dark:text-white">
              Could not start sign-in. Allow site storage and try again.
            </p>
          )}
          <Typography variant="small" className="mt-6 flex justify-center">
            <Link href="javascript:void(0)" onClick={navigateToUserLocalePage}>
              What is Authenticate with Twitch?
            </Link>
          </Typography>
        </CardFooter>
      </Card>
    </div>
  );
}
