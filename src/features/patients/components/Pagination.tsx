// features/patients/components/Pagination.tsx
import Button from "../../../shared/components/Button";

type PaginationProps = {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
};

function Pagination({
    currentPage,
    totalPages,
    onPageChange,
}: PaginationProps) {
    if (!Number.isFinite(totalPages) || totalPages <= 1) {
        return null;
    }

    return (
        <nav aria-label="Pagination">
            <Button
                variant="secondary"
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage <= 1}
            >
                Previous
            </Button>
            <span aria-live="polite">
                Page {currentPage} of {totalPages}
            </span>
            <Button
                variant="secondary"
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage >= totalPages}
            >
                Next
            </Button>
        </nav>
    );
}

export default Pagination;
