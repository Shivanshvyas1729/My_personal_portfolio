import { portfolioData as initialData, hasContent } from "@/data/portfolioData";
import { useCMSData } from "@/context/CMSContext";

const Services = () => {
  const services = useCMSData(d => d.services) || initialData.services;

  if (!hasContent(services)) return null;

  return (
    <section id="services" className="section-padding border-b border-border">
      <div className="container mx-auto max-w-6xl">
        <div className="mb-6 md:mb-10">
          <h2 className="text-2xl md:text-3xl font-heading font-bold text-foreground">
            Engineering Focus
          </h2>
          <p className="text-muted-foreground text-sm md:text-base mt-2 max-w-[55ch]">
            End-to-end system design from data preparation and evaluation through containerized deployment.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 border-t border-border">
          {(services || []).map((service, i) => (
            <div
              key={service.title}
              className={`py-4 md:py-7 border-b border-border ${
                i % 2 === 0 ? "sm:pr-6 md:pr-10 sm:border-r" : "sm:pl-6 md:pl-10"
              }`}
            >
              <span className="block text-xs font-mono text-primary mb-1.5 md:mb-2 tabular-nums">
                0{i + 1}
              </span>
              <h3 className="font-heading font-semibold text-base md:text-lg text-foreground mb-1.5 md:mb-2">
                {service.title}
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed max-w-[50ch] line-clamp-2 md:line-clamp-none">
                {service.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Services;
