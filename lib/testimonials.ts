export type Testimonial = {
  name: string;
  role: string;
  quote: string;
  initials: string;
  rating: 1 | 2 | 3 | 4 | 5;
  feature: string;
};

// Publish only after provenance and permission to display are verified.
export const testimonials: Testimonial[] = [];
