import { Link } from "react-router-dom";
import { BrandMark } from "../components/BrandMark";

export default function NotFound() {
  return (
    <div
      data-theme="warm"
      className="min-h-[100svh] bg-surface text-on-surface flex flex-col items-center justify-center px-4 font-body"
    >
      <div className="text-center max-w-md">
        <div className="flex justify-center mb-6">
          <BrandMark />
        </div>
        <h1 className="font-headline text-5xl sm:text-6xl font-bold text-on-surface mb-4">
          404
        </h1>
        <p className="text-lg text-on-surface-variant mb-8 sm:mb-10 leading-relaxed">
          Looks like you wandered off the trail. Head back to the fire or start a new gathering.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="bg-primary text-on-primary px-8 py-4 rounded-full font-bold text-base hover:bg-primary-dim transition-colors shadow-md"
          >
            Back to Home
          </Link>
          <Link
            to="/create"
            className="bg-surface-container-high text-on-surface px-8 py-4 rounded-full font-bold text-base hover:bg-surface-variant transition-colors"
          >
            Start a Gathering
          </Link>
        </div>
      </div>
    </div>
  );
}
