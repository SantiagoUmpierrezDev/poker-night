using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public record SetCashOutsRequest
(
    [Required, MinLength(1)] CashOutEntry[] CashOuts
) : IValidatableObject
{
    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (CashOuts is not null && CashOuts.Select(c => c.PlayerId).Distinct().Count() != CashOuts.Length)
            yield return new ValidationResult("Duplicate playerIds in cashOuts", [nameof(CashOuts)]);
    }
}
